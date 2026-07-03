import GUI from "lil-gui";

const R2D = 180 / Math.PI;

// 走行パスとライトを実機で調整するパネル。
// r = { choreo, renderer, hemi, key, rimMagenta, rimCyan, neonBounce, lightState, bloom, fog }
export function createGui(r) {
  const gui = new GUI({ title: "Kirakira 調整", width: 320 });

  // ---- 走り（パス）----
  const fp = gui.addFolder("走り（位置・向き）");
  const w = r.choreo.wp;
  const rebuild = () => r.choreo.rebuild();

  const pf = fp.addFolder("走り出し（奥）");
  pf.add(w.entry, "x", -8, 8, 0.05).name("X（左右）").onChange(rebuild);
  pf.add(w.entry, "z", -28, 6, 0.1).name("Z（奥行き）").onChange(rebuild);

  const tf = fp.addFolder("切り返し地点（手前）★");
  tf.add(w.turn, "x", -6, 6, 0.05).name("X（左右）").onChange(rebuild);
  tf.add(w.turn, "z", -6, 8, 0.05).name("Z（手前ほど大）").onChange(rebuild);
  tf.open();

  const xf = fp.addFolder("駆け抜け終点（奥）");
  xf.add(w.exit, "x", -8, 10, 0.05).name("X（左右）").onChange(rebuild);
  xf.add(w.exit, "z", -30, 6, 0.1).name("Z（奥行き）").onChange(rebuild);

  fp.add(w, "bendIn", -4, 4, 0.05).name("侵入カーブの反り").onChange(rebuild);
  fp.add(w, "bendOut", -4, 4, 0.05).name("離脱カーブの反り").onChange(rebuild);
  const hdeg = { v: w.headingOffset * R2D };
  fp.add(hdeg, "v", -180, 180, 1).name("体の向き補正°").onChange((val) => {
    w.headingOffset = val / R2D;
  });
  fp.add(w, "mirrorX").name("左右反転").onChange(rebuild);
  fp.open();

  // ---- 視線（マウス追従） ----
  if (r.lookState) {
    const fk = gui.addFolder("視線（マウス追従）");
    fk.add(r.lookState, "enabled").name("有効");
    fk.add(r.lookState, "strength", 0, 1.5, 0.05).name("追従の強さ");
  }

  // ---- タイミング ----
  const ft = gui.addFolder("タイミング（秒）");
  ft.add(w, "tIn", 1, 10, 0.1).name("侵入").onChange(rebuild);
  ft.add(w, "tTurn", 0.2, 3, 0.05).name("切り返し").onChange(rebuild);
  ft.add(w, "tOut", 1, 10, 0.1).name("離脱").onChange(rebuild);
  ft.add(w, "tHold", 0, 3, 0.1).name("余韻").onChange(rebuild);

  // ---- ライト ----
  const fl = gui.addFolder("ライト");
  fl.add(r.renderer, "toneMappingExposure", 0.2, 2, 0.01).name("露出（キャラ暗→明）");
  fl.add(r.hemi, "intensity", 0, 2, 0.01).name("環境光");

  const kf = fl.addFolder("キーライト");
  kf.add(r.key, "intensity", 0, 3, 0.01).name("強さ");
  kf.addColor({ c: "#" + r.key.color.getHexString() }, "c").name("色").onChange((v) => r.key.color.set(v));
  kf.add(r.key.position, "x", -12, 12, 0.1).name("位置X");
  kf.add(r.key.position, "y", 0, 14, 0.1).name("位置Y（高さ）");
  kf.add(r.key.position, "z", -12, 16, 0.1).name("位置Z");

  const mf = fl.addFolder("リム光（マゼンタ・左）");
  mf.add(r.rimMagenta, "intensity", 0, 5, 0.01).name("強さ");
  mf.addColor({ c: "#" + r.rimMagenta.color.getHexString() }, "c").name("色").onChange((v) => r.rimMagenta.color.set(v));
  mf.add(r.rimMagenta.position, "x", -12, 12, 0.1).name("位置X");
  mf.add(r.rimMagenta.position, "y", 0, 14, 0.1).name("位置Y");
  mf.add(r.rimMagenta.position, "z", -16, 12, 0.1).name("位置Z");

  const cf = fl.addFolder("リム光（シアン・右）");
  cf.add(r.rimCyan, "intensity", 0, 5, 0.01).name("強さ");
  cf.addColor({ c: "#" + r.rimCyan.color.getHexString() }, "c").name("色").onChange((v) => r.rimCyan.color.set(v));
  cf.add(r.rimCyan.position, "x", -12, 12, 0.1).name("位置X");
  cf.add(r.rimCyan.position, "y", 0, 14, 0.1).name("位置Y");
  cf.add(r.rimCyan.position, "z", -16, 12, 0.1).name("位置Z");

  const nf = fl.addFolder("看板の照り返し（追従・暖色）");
  nf.add(r.lightState, "neonBounceBase", 0, 4, 0.01).name("強さ");
  nf.addColor({ c: "#" + r.neonBounce.color.getHexString() }, "c").name("色").onChange((v) => r.neonBounce.color.set(v));

  // ---- ポスト・霧 ----
  const ff = gui.addFolder("ブルーム・霧");
  ff.add(r.bloom, "strength", 0, 2, 0.01).name("ネオンにじみ");
  ff.add(r.bloom, "radius", 0, 1.5, 0.01).name("にじみ半径");
  ff.add(r.bloom, "threshold", 0, 1, 0.01).name("にじみ閾値");
  ff.add(r.fog, "near", 0, 30, 0.5).name("霧の開始");
  ff.add(r.fog, "far", 10, 120, 1).name("霧の終端");

  // ---- 現在値をコンソールに出力（コードに焼き付ける用）----
  const actions = {
    設定を出力: () => {
      const s = {
        path: JSON.parse(JSON.stringify(w)),
        exposure: +r.renderer.toneMappingExposure.toFixed(3),
        hemi: +r.hemi.intensity.toFixed(2),
        key: { intensity: +r.key.intensity.toFixed(2), color: "#" + r.key.color.getHexString(), pos: r.key.position.toArray().map((n) => +n.toFixed(2)) },
        rimMagenta: { intensity: +r.rimMagenta.intensity.toFixed(2), color: "#" + r.rimMagenta.color.getHexString(), pos: r.rimMagenta.position.toArray().map((n) => +n.toFixed(2)) },
        rimCyan: { intensity: +r.rimCyan.intensity.toFixed(2), color: "#" + r.rimCyan.color.getHexString(), pos: r.rimCyan.position.toArray().map((n) => +n.toFixed(2)) },
        neonBounce: { base: +r.lightState.neonBounceBase.toFixed(2), color: "#" + r.neonBounce.color.getHexString() },
        bloom: { strength: +r.bloom.strength.toFixed(2), radius: +r.bloom.radius.toFixed(2), threshold: +r.bloom.threshold.toFixed(2) },
        fog: { near: r.fog.near, far: r.fog.far },
      };
      console.log("=== KIRAKIRA SETTINGS ===\n" + JSON.stringify(s, null, 2));
    },
  };
  gui.add(actions, "設定を出力").name("⬇ 設定をコンソールに出力");

  return gui;
}
