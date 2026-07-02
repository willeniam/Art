---
name: animated-svg-illustration
description: Pencil(.pen)で描いたイラストを、React向けの「動く透過イラスト」に変換する手順。Lottieの代替として、各パーツをインラインSVG化しCSSキーフレーム(transform)でループアニメさせる。ユーザーが「動くイラスト」「Lottieの代わり」「イラストを動かしたい」「透過の動くパーツをReactに」等と言ったら使う。
---

# Pencilイラスト → 動く透過SVG（Lottie代替）

Pencilのベクターイラストを、**単一の自己完結Reactコンポーネント**（インラインSVG＋CSSアニメ）に変換する。
利点: 画像ファイル不要・数KB・透過ネイティブ・拡大しても綺麗・JS/CSSで完全制御。ラスター画像の中間補完（モーフ）より確実。

## 全体フロー
1. **形状を読む**: `mcp__pencil__batch_get` を `includePathGeometry:true, resolveVariables:true, readDepth:2` で呼び、対象フレームの全子ノード（x/y/width/height/fill/cornerRadius/viewBox/geometry）を取得する。ユーザーが手で調整した最新状態を必ず読み直す。
2. **SVGに変換**（下の対応表）。子の並び順 = z順（先頭が背面）。
3. **動かすパーツを特定** → `<g className="...">` で包み、CSS `transform` でアニメ。
4. **1本のキーフレームでループ**。`prefers-reduced-motion` で静止。
5. **納品**: `XxxAnimated.jsx`（単一コンポーネント）。確認用に透過チェッカー背景のHTMLプレビューをArtifact化すると良い。

## Pencilノード → SVG 対応表
- `rectangle` → `<rect x y width height rx={cornerRadius} fill/>`
- `ellipse` → `<ellipse cx={x+w/2} cy={y+h/2} rx={w/2} ry={h/2} fill/>`
- `path`（viewBox付き）→ `<g transform="translate(x,y) scale(w/vbW, h/vbH)"><path d={geometry} fill/></g>`
  - **座標変換の要**: Pencilの `viewBox:[0,0,vbW,vbH]` はノード枠 `(x,y,w,h)` に引き伸ばされる。よって `translate(x,y) scale(w/vbW, h/vbH)` で生の`geometry`をそのまま置ける。x/yを固定した縦横比の異なる`viewBox`（例: 枠h=52 に vbH=92）でも scale が吸収する。
- SVGルート: `viewBox="0 0 <frame.w> <frame.h>"`（Pencilと同じ y-down 座標）。frameに`fill`が無ければ背景は透過。

## アニメの型（実績パターン）
- **パーツを動かす前にz順を直す**: 前面に出したいパーツ（例: 上に乗せる手）はSVG上でそのパーツより後に描く。Pencilは編集せず、SVG側の並びだけで解決する。
- **開閉（ノートPCの蓋など）**: 蓋グループに `transform-box: fill-box; transform-origin: 50% 100%;` を付け、`transform: scaleY(1) ↔ scaleY(0.02)`。下辺(ヒンジ)を軸に畳む/開く2Dフェイク。ロゴ等を同じグループに入れると一緒に畳まれる。
- **タイピング/微動**: 手グループを `transform: translate(0,-3px)` 前後で小刻みに。左右で逆位相にすると交互に打つ。
- **持ち替え等の移動**: `translate(Δx, Δy)` で別位置へ。腕は静止のままだと隙間が出るので移動量は小さめ(~20px)・短時間に。
- **タイミング設計**: 1本のキーフレームを % で区切る。長さは `--wp-speed`(= `animation-duration`) で全体調整、各フェーズ比率は % を編集。例（11秒ループ）: 0–68% 作業 / 68–74% 閉じる / 74–80% 閉じたまま / 80–86% 開く / 86–100% 待機。
- **必須**: `@media (prefers-reduced-motion: reduce) { animation: none; }`。

## コンポーネントの骨組み
```jsx
export default function XxxAnimated({ width = 320, duration, className = "", style }) {
  const vars = duration ? { "--wp-speed": duration } : undefined;
  return (
    <div className={`wp-illus ${className}`} style={{ width, ...vars, ...style }}>
      <style>{css}</style>
      <svg viewBox="0 0 400 420" width="100%" height="auto" role="img" aria-label="...">
        {/* 背面→前面の順にノードを配置。動くパーツは <g className="..."> で包む */}
      </svg>
    </div>
  );
}
const css = `
.wp-illus { display:inline-block; line-height:0; --wp-speed: 11s; }
.wp-illus .wp-lid { transform-box:fill-box; transform-origin:50% 100%;
  animation: wp-lid var(--wp-speed) ease-in-out infinite; }
@keyframes wp-lid { 0%,68%{transform:scaleY(1)} 74%{transform:scaleY(.02)}
  80%{transform:scaleY(.02)} 86%,100%{transform:scaleY(1)} }
@media (prefers-reduced-motion: reduce){ .wp-illus [class^="wp-"]{animation:none} }
`;
```

## ハマりどころ
- **z順**: 上に乗せる手を後ろに描くと蓋の裏に隠れる。前面へ並べ替える。
- **`0` の単位**: `translate(0,-3px)` は可（先頭0は無単位OK）。
- **CSP**: Artifactプレビューは外部フォント/画像不可。SVGは全てインラインなので問題なし。
- **Pencilの`.pen`は暗号化**: Read/Grep禁止、必ず `mcp__pencil__*` 経由で読む。

## 実例
このプロジェクトの `WorkingPerson.jsx`（デスクでPC作業→左手を添えて閉じる→開く、をループ）が完成形の参照実装。
