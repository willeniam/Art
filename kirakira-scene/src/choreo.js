import * as THREE from "three";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 速度プロファイル: 0..1 の正規化時間 -> 曲線上の弧長パラメータ u (0..1)
function arcParam(tn, vStart, vEnd, rampIn, rampOut) {
  const N = 64;
  let total = 0;
  let acc = 0;
  const vel = (u) => {
    let v = 1;
    if (u < rampIn) v *= vStart + (1 - vStart) * (u / rampIn);
    if (u > 1 - rampOut) v *= vEnd + (1 - vEnd) * ((1 - u) / rampOut);
    return v;
  };
  const seg = new Array(N);
  for (let i = 0; i < N; i++) {
    const v = vel((i + 0.5) / N);
    seg[i] = v;
    total += v;
  }
  const target = tn * total;
  for (let i = 0; i < N; i++) {
    if (acc + seg[i] >= target) {
      return (i + (target - acc) / seg[i]) / N;
    }
    acc += seg[i];
  }
  return 1;
}

function angleLerp(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

const smooth = (k) => k * k * (3 - 2 * k);

export class Choreo {
  constructor() {
    // GUI で編集する調整値。地面上の (x,z) と時間・向き。
    this.wp = {
      entry: { x: -8, z: -13.8 }, // 走り出し（奥）
      turn: { x: -0.8, z: 3.6 }, // 手前の切り返し地点（最重要）
      exit: { x: 3.9, z: -20 }, // 駆け抜けの終点（奥）
      bendIn: 1.95, // 侵入カーブの横反り
      bendOut: 2.15, // 離脱カーブの横反り
      tIn: 5.7,
      tTurn: 0.75,
      tOut: 4.4,
      tHold: 0.8,
      headingOffset: 0, // ラジアン。体の向きの微調整
      mirrorX: false, // 左右反転（走る向きを反転）
    };

    this._pos = new THREE.Vector3();
    this._tan = new THREE.Vector3();
    this.rebuild();
  }

  // 2 点 + 横反りから滑らかな弧を作る
  _arc(a, b, bend, sign) {
    const A = V(sign * a.x, 0, a.z);
    const B = V(sign * b.x, 0, b.z);
    const mid = A.clone().lerp(B, 0.5);
    const dir = B.clone().sub(A);
    const perp = V(-dir.z, 0, dir.x).normalize();
    mid.addScaledVector(perp, sign * bend);
    return new THREE.CatmullRomCurve3([A, mid, B], false, "catmullrom", 0.5);
  }

  rebuild() {
    const w = this.wp;
    const sign = w.mirrorX ? -1 : 1;
    this.curveIn = this._arc(w.entry, w.turn, w.bendIn, sign);
    this.curveOut = this._arc(w.turn, w.exit, w.bendOut, sign);
    this.tIn = w.tIn;
    this.tTurn = w.tTurn;
    this.tOut = w.tOut;
    this.tHold = w.tHold;
    this.T = this.tIn + this.tTurn + this.tOut + this.tHold;
    this.vMax = this.curveIn.getLength() / this.tIn;
  }

  // t (0..T) -> { pos, heading, speed01, crouch, leanZ, phase }
  sample(t) {
    const out = { pos: this._pos, heading: 0, speed01: 1, crouch: 0, leanZ: 0, phase: "in" };

    const hIn = this._headingAt(this.curveIn, 1);
    const hOut = this._headingAt(this.curveOut, 0);

    if (t < this.tIn) {
      const u = arcParam(t / this.tIn, 1, 0.3, 0.12, 0.22);
      this.curveIn.getPointAt(u, this._pos);
      out.heading = this._headingAt(this.curveIn, u);
      out.speed01 = u > 0.78 ? 0.3 + 0.7 * (1 - (u - 0.78) / 0.22) : 1;
      out.phase = "in";
    } else if (t < this.tIn + this.tTurn) {
      const k = (t - this.tIn) / this.tTurn;
      const ks = smooth(k);
      this.curveIn.getPointAt(1, this._pos);
      this.curveIn.getTangentAt(1, this._tan);
      const skid = 0.35 * Math.sin(Math.PI * Math.min(k * 1.6, 1));
      this._pos.addScaledVector(this._tan, skid);
      out.heading = angleLerp(hIn, hOut, ks);
      out.speed01 = 0.2;
      out.crouch = Math.sin(Math.PI * k);
      out.leanZ = 0.35 * Math.sin(Math.PI * ks);
      out.phase = "turn";
    } else if (t < this.tIn + this.tTurn + this.tOut) {
      const u = arcParam((t - this.tIn - this.tTurn) / this.tOut, 0.3, 1, 0.2, 0.05);
      this.curveOut.getPointAt(u, this._pos);
      out.heading = this._headingAt(this.curveOut, u);
      out.speed01 = u < 0.18 ? 0.3 + 0.7 * (u / 0.18) : 1;
      out.phase = "out";
    } else {
      this.curveOut.getPointAt(1, this._pos);
      out.heading = hOut;
      out.speed01 = 0.9;
      out.phase = "hold";
    }
    out.heading += this.wp.headingOffset;
    return out;
  }

  _headingAt(curve, u) {
    curve.getTangentAt(u, this._tan);
    return Math.atan2(this._tan.x, this._tan.z);
  }
}
