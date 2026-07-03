import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { RunCycle } from "./runCycle.js";
import { Choreo } from "./choreo.js";
import { createRain, createNeonSigns, createCables } from "./foreground.js";
import { createGui } from "./gui.js";
import { LookController } from "./look.js";

const params = new URLSearchParams(location.search);
const FREEZE_T = params.has("t") ? parseFloat(params.get("t")) : null;
const NO_BLOOM = params.has("nobloom");
const SHIFT = params.has("shift") ? parseFloat(params.get("shift")) : 0.22; // 地平線を下へずらす率
const FOV = params.has("fov") ? parseFloat(params.get("fov")) : 40;
const CAM_Y = params.has("camy") ? parseFloat(params.get("camy")) : 1.35;
const FIXED = params.has("fixed"); // 固定タイムステップ（録画用）: window.__step() で1フレーム進める

// ---------- renderer ----------
const app = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.68; // 背景は toneMapped:false なのでキャラ側だけ沈む
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0d1522, 8, 48); // 奥へ行くほど夜の靄に沈める

// ---------- camera（レベル + レンズシフトで地平線位置を合わせる） ----------
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.1, 300);
camera.position.set(0, CAM_Y, 7.5);

function applyShift() {
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, 0, -SHIFT * innerHeight, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
}
applyShift();

// ---------- 背景プレーン（フラスタムぴったり） ----------
const BG_Z = -60;
let bgMesh = null;
new THREE.TextureLoader().load("/bg.png", (tex) => {
  tex.colorSpace = THREE.SRGBColorSpace;
  const { w, h, cx, cy } = frustumRectAtZ(BG_Z);
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
  bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  bgMesh.scale.setScalar(1.02); // カメラスウェイ分のマージン
  bgMesh.position.set(cx, cy, BG_Z);
  scene.add(bgMesh);
  console.log(`[bg] plane ${w.toFixed(1)}x${h.toFixed(1)} at z=${BG_Z} center=(${cx.toFixed(1)},${cy.toFixed(1)})`);
});

// カメラのフラスタムが z=depth 平面と交わる矩形（ビューオフセット込み）
function frustumRectAtZ(planeZ) {
  camera.updateMatrixWorld();
  const corners = [];
  for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(camera);
    const dir = v.sub(camera.position);
    const t = (planeZ - camera.position.z) / dir.z;
    corners.push(camera.position.clone().addScaledVector(dir, t));
  }
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return { w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

// ---------- 地面（影受けのみ） ----------
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 80),
  new THREE.ShadowMaterial({ opacity: 0.4 }),
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, 0, -20);
ground.receiveShadow = true;
scene.add(ground);

// ---------- ライティング ----------
const hemi = new THREE.HemisphereLight(0x3a4a7a, 0x1a1024, 0.32);
scene.add(hemi);

const key = new THREE.DirectionalLight(0x6f8fd8, 0.45);
key.position.set(-3, 6, 10);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -8;
key.shadow.camera.right = 8;
key.shadow.camera.top = 8;
key.shadow.camera.bottom = -8;
key.shadow.camera.far = 60;
scene.add(key);

const rimMagenta = new THREE.DirectionalLight(0xff2f8f, 2.2);
rimMagenta.position.set(-6, 3, -8);
scene.add(rimMagenta);

const rimCyan = new THREE.DirectionalLight(0x22d8ff, 1.8);
rimCyan.position.set(6, 3.5, -5);
scene.add(rimCyan);

// キャラに追従する「看板の照り返し」（暖色・フリッカー）
const neonBounce = new THREE.PointLight(0xff9040, 1.2, 9, 2);
scene.add(neonBounce);
const lightState = { neonBounceBase: 1.1 }; // フリッカーの基準強度（GUIで調整）

// ---------- 視線（マウス追従） ----------
const lookState = { enabled: true, strength: 1.0 };
const mouseNdc = new THREE.Vector2(0, 0.05); // 既定は正面やや上
const lookTarget = new THREE.Object3D(); // VRM の目（lookAt）用ターゲット
scene.add(lookTarget);
let look = null;
const _lookDir = new THREE.Vector3();
const _headPos = new THREE.Vector3();
addEventListener("pointermove", (e) => {
  mouseNdc.x = (e.clientX / innerWidth) * 2 - 1;
  mouseNdc.y = -(e.clientY / innerHeight) * 2 + 1;
});

// ---------- ポストプロセス ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.85);
if (!NO_BLOOM) composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- VRM ----------
let vrm = null;
let run = null;
const choreo = new Choreo();
const charRoot = new THREE.Group();
scene.add(charRoot);

// 足元のコンタクトシャドウ（放射グラデーションのブロブ）
{
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.75)");
  g.addColorStop(0.6, "rgba(0,0,0,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const blobTex = new THREE.CanvasTexture(cv);
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.7),
    new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.02;
  charRoot.add(blob);
}

const loader = new GLTFLoader();
loader.register((parser) => new VRMLoaderPlugin(parser));
loader.load(
  "/kirakira.vrm",
  (gltf) => {
    vrm = gltf.userData.vrm;
    VRMUtils.removeUnnecessaryVertices?.(gltf.scene);
    VRMUtils.combineSkeletons?.(gltf.scene);
    VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
      }
    });
    charRoot.add(vrm.scene);
    run = new RunCycle(vrm);
    look = new LookController(run.s);
    if (vrm.lookAt) vrm.lookAt.target = lookTarget; // 目（視線）もマウスへ

    const box = new THREE.Box3().setFromObject(vrm.scene);
    const size = box.getSize(new THREE.Vector3());
    console.log(
      `[vrm] loaded meta=${vrm.meta?.metaVersion} height=${size.y.toFixed(2)}m ` +
        `expressions=${vrm.expressionManager ? Object.keys(vrm.expressionManager.expressionMap).join(",") : "none"}`,
    );
    window.__vrmReady = true;
  },
  undefined,
  (e) => console.error("[vrm] load error", e),
);

// ---------- 前景（雨・ネオン・ケーブル） ----------
const updateRain = createRain(scene);
const updateSigns = createNeonSigns(scene);
createCables(scene);

// ---------- 調整GUI（録画・フリーズ時は非表示） ----------
if (!FIXED && FREEZE_T === null && !params.has("nogui")) {
  createGui({ choreo, renderer, hemi, key, rimMagenta, rimCyan, neonBounce, lightState, lookState, bloom, fog: scene.fog });
}

// ---------- ループ ----------
const clock = new THREE.Clock();
let simT = 0; // シミュレーション時刻（固定ステップ録画と共用）

function advance(dt) {
  simT += dt;
  const tt = simT;
  if (vrm && run) {
    const t = FREEZE_T ?? simT % choreo.T;
    const s = choreo.sample(t);
    charRoot.position.copy(s.pos);
    charRoot.rotation.y = s.heading;
    run.update(dt, s);

    // マウス方向のワールド点を求め、頭・首・目を追従（run の上に加算）
    if (look && lookState.enabled) {
      const dist = camera.position.distanceTo(s.pos) || 8;
      _lookDir.set(mouseNdc.x, mouseNdc.y, 0.5).unproject(camera).sub(camera.position).normalize();
      lookTarget.position.copy(camera.position).addScaledVector(_lookDir, dist);
      _headPos.set(s.pos.x, 1.4, s.pos.z); // 頭のおおよそのワールド位置
      look.update(_headPos, lookTarget.position, s.heading, dt, lookState.strength, run.n.neck, run.n.head);
    }

    // フェーズ連動の表情＋自動まばたき
    const em = vrm.expressionManager;
    if (em) {
      const turnK = s.crouch ?? 0;
      em.setValue("aa", s.phase === "out" ? 0.15 : 0.25 + 0.3 * turnK); // 呼吸
      em.setValue("angry", 0.55 * turnK); // ターンの力み
      em.setValue("happy", s.phase === "out" ? 0.35 : 0.1);
      const blinkT = tt % 3.1;
      em.setValue("blink", blinkT < 0.12 ? Math.sin((blinkT / 0.12) * Math.PI) : 0);
    }
    vrm.update(dt);

    // 照り返しライト: キャラの左上前方・ネオンらしく揺らぐ
    neonBounce.position.set(s.pos.x - 1.4, 2.2, s.pos.z + 1.2);
    neonBounce.intensity =
      lightState.neonBounceBase +
      0.35 * Math.sin(tt * 13.7) * Math.sin(tt * 3.1) +
      (Math.random() < 0.02 ? -0.6 : 0);
  }
  // 前景更新＋ごく浅いカメラスウェイ（背景プレーンとの視差で奥行きを出す）
  updateRain(dt);
  updateSigns(tt);
  camera.position.x = 0.1 * Math.sin(tt * 0.35);
  camera.position.y = CAM_Y + 0.025 * Math.sin(tt * 0.9);
  composer.render();
}

if (FIXED) {
  window.__step = (dt = 1 / 30) => advance(dt);
  advance(1 / 30); // 初期フレーム
} else {
  const tick = () => {
    requestAnimationFrame(tick);
    advance(Math.min(clock.getDelta(), 0.05));
  };
  tick();
}

addEventListener("resize", () => {
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  applyShift();
  if (bgMesh) {
    const { w, h, cx, cy } = frustumRectAtZ(BG_Z);
    bgMesh.geometry.dispose();
    bgMesh.geometry = new THREE.PlaneGeometry(w, h);
    bgMesh.position.set(cx, cy, BG_Z);
  }
});
