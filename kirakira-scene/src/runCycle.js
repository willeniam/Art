import * as THREE from "three";

// 手続き走りサイクル。three-vrm の normalized humanoid bones を直接駆動する。
//
// 座標系メモ（VRM1 normalized、キャラは +Z を向く）:
//  - 下向きボーン（脚・下ろした腕）: 前方スイング = rotation.x 負
//  - 膝の屈曲（足首が後ろへ） = rotation.x 正
//  - 上向きボーン（脊椎）: 前傾 = rotation.x 正
//  - 足（つま先 +Z）: つま先立ち = rotation.x 正
//  - VRM0 は normalized 空間が -Z 向きなので x/z 成分を反転（three-vrm 公式
//    loadMixamoAnimation と同じ流儀）。

const BONES = [
  "hips", "spine", "chest", "upperChest", "neck", "head",
  "leftShoulder", "rightShoulder",
  "leftUpperArm", "rightUpperArm", "leftLowerArm", "rightLowerArm",
  "leftHand", "rightHand",
  "leftUpperLeg", "rightUpperLeg", "leftLowerLeg", "rightLowerLeg",
  "leftFoot", "rightFoot",
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class RunCycle {
  constructor(vrm) {
    this.vrm = vrm;
    this.s = vrm.meta?.metaVersion === "0" ? -1 : 1;
    this.n = {};
    for (const b of BONES) this.n[b] = vrm.humanoid.getNormalizedBoneNode(b);
    this.hipsRest = this.n.hips.position.clone();
    this.phi = 0;

    // 指を軽く握る（一度だけ設定）
    for (const side of ["left", "right"]) {
      const sign = side === "left" ? -1 : 1;
      for (const finger of ["Index", "Middle", "Ring", "Little"]) {
        for (const [seg, curl] of [["Proximal", 0.5], ["Intermediate", 0.6], ["Distal", 0.35]]) {
          const b = vrm.humanoid.getNormalizedBoneNode(`${side}${finger}${seg}`);
          if (b) b.rotation.set(0, 0, sign * curl);
        }
      }
    }

    this._e = new THREE.Euler();
    this._q1 = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
  }

  _setE(name, x, y, z) {
    const b = this.n[name];
    if (!b) return;
    b.rotation.set(this.s * x, y, this.s * z);
  }

  // 上腕: 「下ろす(Z)」→「振る(親空間X)」の順で合成
  _setArm(name, swingX, downZ) {
    const b = this.n[name];
    if (!b) return;
    this._q1.setFromEuler(this._e.set(swingX * this.s, 0, 0));
    this._q2.setFromEuler(this._e.set(0, 0, downZ * this.s));
    b.quaternion.copy(this._q1).multiply(this._q2);
  }

  // dt: 秒, s: Choreo.sample の戻り値
  update(dt, s) {
    const sp = clamp01(s.speed01);
    const crouch = clamp01(s.crouch ?? 0);
    const leanZ = s.leanZ ?? 0;

    // ストライド位相（速度でケイデンス変化）
    const freq = 1.35 * (0.25 + 0.75 * sp);
    this.phi += Math.PI * 2 * freq * dt;
    const p = this.phi;

    const amp = 0.3 + 0.7 * sp; // 振幅スケール

    // ---- 脚（左 ψ=p, 右 ψ=p+π）----
    for (const [side, psi] of [["left", p], ["right", p + Math.PI]]) {
      const fwd = Math.cos(psi); // +1 = その脚が最前
      const rec = Math.max(0, -Math.sin(psi)); // 後→前へ戻すリカバリ窓
      const sta = Math.max(0, Math.sin(psi)); // 前→後へ蹴るスタンス窓

      const thighFwd = 0.22 + 0.78 * amp * fwd + 0.35 * crouch;
      const knee =
        0.22 +
        1.75 * amp * Math.pow(rec, 1.2) +
        0.3 * amp * sta * sta +
        0.9 * crouch;
      const foot = 0.45 * amp * rec - 0.12 + 0.1 * crouch;

      this._setE(`${side}UpperLeg`, -thighFwd, 0, 0);
      this._setE(`${side}LowerLeg`, knee, 0, 0);
      this._setE(`${side}Foot`, foot, 0, 0);
    }

    // ---- 腕（脚と逆位相）----
    const armDown = 1.28 - 0.5 * crouch; // ターン中は腕を開いてバランス
    const armAmp = 0.6 * amp;
    const fwdL = -Math.cos(p) * armAmp;
    const fwdR = -Math.cos(p + Math.PI) * armAmp;
    this._setArm("leftUpperArm", -(0.05 + fwdL), -armDown);
    this._setArm("rightUpperArm", -(0.05 + fwdR), armDown);
    const bend = 1.35; // ランナーは肘 ~90° を維持
    const nL = this.n.leftLowerArm;
    if (nL) nL.rotation.set(0, -bend, 0);
    const nR = this.n.rightLowerArm;
    if (nR) nR.rotation.set(0, bend, 0);

    // ---- 体幹 ----
    const lean = 0.1 + 0.3 * sp + 0.15 * crouch;
    const hipYaw = -0.1 * amp * Math.cos(p);
    const hipRoll = 0.05 * amp * Math.sin(p);
    this._setE("hips", 0.25 * lean, hipYaw, hipRoll + 0.35 * leanZ);
    this._setE("spine", 0.4 * lean, 0, 0.4 * leanZ);
    this._setE("chest", 0.35 * lean, 0.14 * amp * Math.cos(p), 0.25 * leanZ);
    this._setE("neck", -0.2 * lean, 0, -0.2 * leanZ);
    this._setE("head", -0.35 * lean + 0.04 * Math.sin(2 * p), 0, -0.3 * leanZ);

    // ---- 腰の上下動（弾み）----
    const bob = sp * (-0.045 + 0.055 * Math.sin(2 * p - 0.7)) - 0.14 * crouch;
    this.n.hips.position.set(this.hipsRest.x, this.hipsRest.y + bob, this.hipsRest.z);
  }
}
