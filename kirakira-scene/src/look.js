import * as THREE from "three";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 頭・首を的（マウスのワールド座標）へ向ける。走りモーションの上に加算する。
export class LookController {
  constructor(sign = 1) {
    this.sign = sign; // VRM0 の x/z 反転に合わせる（VRM1 は 1）
    this.yaw = 0;
    this.pitch = 0;
  }

  // headPos/targetPos: ワールド座標, heading: キャラの向き(rad), neck/head: normalized bone
  update(headPos, targetPos, heading, dt, strength, neck, head) {
    const dx = targetPos.x - headPos.x;
    const dy = targetPos.y - headPos.y;
    const dz = targetPos.z - headPos.z;

    // キャラの正面（heading）を基準にした相対ヨー
    let yaw = Math.atan2(dx, dz) - heading;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;
    const distH = Math.hypot(dx, dz);
    let pitch = -Math.atan2(dy, distH);

    // 首が回りすぎないようクランプ。真後ろは追わない。
    yaw = clamp(yaw, -0.85, 0.85) * strength;
    pitch = clamp(pitch, -0.45, 0.4) * strength;

    // なめらかに追従
    const k = Math.min(1, dt * 9);
    this.yaw += (yaw - this.yaw) * k;
    this.pitch += (pitch - this.pitch) * k;

    // 首と頭に配分して加算（run が set 済みの回転に足す）
    const s = this.sign;
    neck.rotation.y += s * 0.42 * this.yaw;
    head.rotation.y += s * 0.58 * this.yaw;
    neck.rotation.x += s * 0.42 * this.pitch;
    head.rotation.x += s * 0.58 * this.pitch;
  }
}
