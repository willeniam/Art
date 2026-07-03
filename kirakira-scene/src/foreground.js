import * as THREE from "three";

// ---------------- 雨 ----------------
const RAIN_N = 900;
const RAIN_VOL = { x0: -12, x1: 12, y0: 0, y1: 14, z0: -28, z1: 8 };

export function createRain(scene) {
  const pos = new Float32Array(RAIN_N * 2 * 3);
  const drops = [];
  for (let i = 0; i < RAIN_N; i++) {
    drops.push({
      x: THREE.MathUtils.randFloat(RAIN_VOL.x0, RAIN_VOL.x1),
      y: THREE.MathUtils.randFloat(RAIN_VOL.y0, RAIN_VOL.y1),
      z: THREE.MathUtils.randFloat(RAIN_VOL.z0, RAIN_VOL.z1),
      len: THREE.MathUtils.randFloat(0.25, 0.6),
      vy: -THREE.MathUtils.randFloat(9, 14),
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0x9fc0e8,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  scene.add(lines);

  const wind = new THREE.Vector3(-0.8, 0, -0.3);
  return function updateRain(dt) {
    const a = geo.attributes.position.array;
    for (let i = 0; i < RAIN_N; i++) {
      const d = drops[i];
      d.y += d.vy * dt;
      d.x += wind.x * dt;
      d.z += wind.z * dt;
      if (d.y < RAIN_VOL.y0) {
        d.y = RAIN_VOL.y1;
        d.x = THREE.MathUtils.randFloat(RAIN_VOL.x0, RAIN_VOL.x1);
        d.z = THREE.MathUtils.randFloat(RAIN_VOL.z0, RAIN_VOL.z1);
      }
      const j = i * 6;
      // 速度方向に沿ったストリーク
      const k = d.len / Math.abs(d.vy);
      a[j] = d.x;
      a[j + 1] = d.y;
      a[j + 2] = d.z;
      a[j + 3] = d.x - wind.x * k;
      a[j + 4] = d.y + d.len;
      a[j + 5] = d.z - wind.z * k;
    }
    geo.attributes.position.needsUpdate = true;
  };
}

// ---------------- 手前ネオン看板 ----------------
function neonCanvas(chars, colorMain, colorCore) {
  const W = 220, CH = 210, PAD = 26;
  const H = PAD * 2 + CH * chars.length;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  // パネル
  ctx.fillStyle = "rgba(7,9,16,0.94)";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = colorMain;
  ctx.lineWidth = 5;
  ctx.shadowColor = colorMain;
  ctx.shadowBlur = 18;
  ctx.strokeRect(7, 7, W - 14, H - 14);
  // 縦書き文字
  ctx.font = "170px 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < chars.length; i++) {
    const y = PAD + CH * (i + 0.5);
    ctx.shadowColor = colorMain;
    ctx.shadowBlur = 34;
    ctx.fillStyle = colorMain;
    ctx.fillText(chars[i], W / 2, y);
    ctx.shadowBlur = 10;
    ctx.fillStyle = colorCore;
    ctx.fillText(chars[i], W / 2, y);
  }
  return cv;
}

export function createNeonSigns(scene) {
  const signs = [];

  function addSign(chars, colorMain, pos, rotY, height, phase) {
    const cv = neonCanvas(chars, colorMain, "#ffffff");
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const w = (height * cv.width) / cv.height;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, height), mat);
    mesh.position.copy(pos);
    mesh.rotation.y = rotY;
    scene.add(mesh);
    signs.push({ mat, phase, base: 1 });
    return mesh;
  }

  // 左端・カメラ至近の縦看板（フレーム左を締める）
  addSign("西暦二〇九九", "#ff2f8f", new THREE.Vector3(-2.95, 2.8, 2.6), 0.45, 2.4, 0);
  // 右端・少し奥の縦看板
  addSign("新宿・夜", "#22d8ff", new THREE.Vector3(4.35, 2.85, 0.6), -0.5, 1.9, 2.1);

  return function updateSigns(t) {
    for (const s of signs) {
      // ネオンのちらつき（時々暗落ち）
      const flick =
        0.74 +
        0.12 * Math.sin(t * 17.3 + s.phase) * Math.sin(t * 5.1 + s.phase * 3) +
        (Math.sin(t * 2.3 + s.phase) > 0.995 ? -0.45 : 0);
      s.mat.color.setScalar(THREE.MathUtils.clamp(flick, 0.3, 0.9));
    }
  };
}

// ---------------- 垂れ下がりケーブル（上端のシルエット） ----------------
export function createCables(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x04060b, fog: false });
  const defs = [
    { a: new THREE.Vector3(-6, 5.4, 3.0), b: new THREE.Vector3(6, 6.2, 1.0), sag: 1.4 },
    { a: new THREE.Vector3(-5, 6.6, 4.5), b: new THREE.Vector3(5.5, 5.2, 3.5), sag: 1.1 },
    { a: new THREE.Vector3(-6.5, 4.8, 0.5), b: new THREE.Vector3(7, 6.8, -2.0), sag: 1.8 },
  ];
  for (const d of defs) {
    const mid = d.a.clone().lerp(d.b, 0.5);
    mid.y -= d.sag;
    const curve = new THREE.CatmullRomCurve3([d.a, mid, d.b]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.022, 5), mat);
    scene.add(tube);
  }
}
