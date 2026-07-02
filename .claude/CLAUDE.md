# Art プロジェクト — Pencil デザイン作業メモ

このリポジトリは Pencil 拡張（`.pen` ファイル）でデザインを作る場所。以下は毎回踏むフロー・ハマりどころ。

## 作業開始時に必ずやること
1. **`get_editor_state({ include_schema: true })` を最初に呼ぶ。** スキーマが無いと他の Pencil ツールは使えない。
2. `.pen` は暗号化されている。**Read / Grep は禁止。** 必ず `mcp__pencil__*` ツール経由で読む。
3. 既存構造の把握は `get_editor_state` → `snapshot_layout` → `batch_get` の順で。

## batch_design のハマりどころ
- **予約グローバル名を変数にしない。** `screen` は `window.screen` と衝突して `is not defined` エラーになった。`scr` など固有名にするか、返却された ID を直接使う。
- 変数は `const`/`let` を使わず `foo = Insert(...)` で代入すると次の呼び出しにも残る。ただし ID を直接使うのが確実。
- 1 回の batch は 1 セクションに絞る。失敗すると **そのブロック全部ロールバック** される。
- 作りかけの root フレームは `placeholder: true`、完成したら外す。
- ノードには必ず `name` を付ける（返却 ID→name マップが次の操作で効く）。

## Pencil スキーマの要点（間違えやすい所）
- **テキストは `fill` が無いと透明で見えない。** emoji も同じ。
- テキスト折返しは `textGrowth`：`auto`（幅無視・折返し無し）/ `fixed-width`（要 width）/ `fixed-width-height`（要 width+height）。
- `layout` と `padding` は **frame のみ**。他ノードに付けるとエラー。
- サイズは固定 px より `fill_container` / `fit_content` を優先。`%` や `vh`/`calc` は非対応。
- 装飾の絶対配置レイヤーは `layoutPosition:"absolute"` + `layout:"none"` で全面フレームを重ねる（先に入れた子が背面、後が前面）。
- CSS の感覚で書かない。Pencil 独自レイアウト。スキーマに無いプロパティは存在しない。

## このプロジェクトでよく使う値
- **A4 縦 = 794 × 1123 px**（A4 横なら 1123 × 794）。
- ゲーム風タイトルで使ったフォント：見出し `Press Start 2P`、本文 `Inter`。Google Fonts は全部使える。
- 完成後は `get_screenshot`（セクション単位、使いすぎ注意）で見た目を確認する。

## 描画されない時（重要・ハマった）
- **このドキュメントはアートボード枠 `YKsGt`（"Welcome to Pencil"）の中だけが描画される。** `document` 直下に兄弟トップレベルframeを作ると、レイアウト・座標は正しく入るのに**スクショが真っ白**になる（変数fillもリテラルfillも不可視）。
- 対策：新規デザインは `Move(node, "YKsGt")` で **アートボード内に入れる**。必要なら `YKsGt` の width/height を広げて隣に並べる。既存のゲーム画面 `S2OZLQ` も `YKsGt` の子として配置されている。
- `placeholder: true` の間はフレームがプレースホルダ表示になり中身が出ない。さらに snapshot 上で子が **+50px** ずれて見えるのはプレースホルダのヘッダ分。**作業が終わったら必ず `placeholder:false`。**
- ファイルは2パスで同一実体：アクティブ表示は `Projects/Art/pencil-welcome.pen`、実体ストレージは `~/.pencil/documents/<GUID>/pencil-welcome.pen`。`filePath:""` で両方に反映される（別ドキュメントではない）。
- 画像は `Generate(node,"ai"|"stock",prompt)`。stock は見つからないと無反映で警告が出る（キーワードは1–3語の具体名詞）。**AI画像は非同期**で後から反映される。

## 保存について
- **Pencil MCP に「保存」ツールは無い。** `batch_design` の変更は Pencil エディタにリアルタイム反映され、永続化はエディタ側が担当する。
- したがって Claude 側から明示的な保存操作はできない。保存はユーザーがエディタで行う（前回のファイルは保存済み）。
