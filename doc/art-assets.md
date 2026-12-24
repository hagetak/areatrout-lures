# ブランド・サイト素材まとめ

`エリアトラウトルアー図鑑（areatrout-lures）` のビジュアル素材の一覧、デザイン方針、再生成手順をまとめたドキュメントです。
SNS 素材（X / YouTube / Instagram / TikTok のアイコン・ヘッダー・バナー・カバー）も `pnpm art` で作れます。一覧と使い方は `assets/sns/README.md`。

---

## 1. デザイン・画風の方針

- **モチーフ**: 管理釣り場（エリア）のポンドの水面・波紋、小さなトラウトスプーン。人物・特定メーカーの製品・ロゴは描かない
- **色調**: サイトのテーマ色に合わせる。ポンドブルー（`#1D4E89` / `#14365F` / `#38BDF8`）を基調に、差し色はオレ金オレンジ（`#F76707` / `#FFD166`）
- **禁止事項（AI 質感の排除）**:
  - 背景への暖色バイアス（オレンジ/アンバー/ゴールデンアワー寄り）。暖色はスプーン本体だけ
  - 紙・布・キャンバス・リネン質感、セピア/ビンテージ調、レトロフィルム粒状、油絵/厚塗りタッチ、過剰な HDR 発光
- **文字**: 画像生成 AI には文字を一切描かせない（`no text, no letters, no numbers, no watermark`）。OGP 画像の文字は `app/opengraph-image.tsx` で合成する

---

## 2. いま入っている素材

移植時に、AI 画像生成を使わず SVG から作ったもの（波紋＋スプーンのイラスト調）が入っています。`pnpm art` で AI 生成すると、同じパスに写真調の素材で上書きされます。

| パス | 用途 |
|---|---|
| `public/art/icon/brand-mark.webp` / `brand-mark-128.png` | ヘッダーロゴ・OGP のアイコン |
| `app/icon.png` / `app/apple-icon.png` / `public/icon-192.png` / `public/icon-512.png` / `public/favicon.ico` | favicon・アプリアイコン |
| `public/art/site/hero-area.webp` | トップページのヒーロー背景 |
| `public/art/site/banner-lures.webp` / `banner-brands.webp` | 一覧ページのバナー |
| `public/art/site/ogp-bg.png` | OGP 画像の背景 |
| `public/art/common/area-vertical-9x16.webp` | ショート動画の縦背景 |
| `public/art/common/underwater-texture.webp` | ショート動画の暗い水中背景（渓流版から流用。底石の写真） |
| `public/images/placeholder.png` | ルアー画像のプレースホルダー |

---

## 3. 生成パイプライン（`scripts/art/`）

`hagetak/Liangshan` の `scripts/art/generate.ts` をベースにしています。

| ファイル | 役割 |
|---|---|
| `scripts/art/catalog.ts` | 素材 7 点のプロンプト・サイズ・比率・出力先（`ANTI_AI_SLOP` / `AREA_PHOTO_STYLE` / `ICON_STYLE`） |
| `scripts/art/generate.ts` | Gemini 画像生成（Vertex AI / Gemini API）＋ `sharp` リサイズ・最適化＋マニフェスト記録 |
| `scripts/art/postprocess.ts` | マルチサイズ `.ico` ビルド・アイコン派生・OGP 背景とプレースホルダーの派生 |
| `scripts/art/postprocess.test.ts` | カタログ制約（重複・禁止質感ルール）と ICO バイナリ構造のユニットテスト |
| `src/data/artManifest.json` | 生成済みキーの記録 |
| `.art/raw/` | 生成時の生 PNG（`.gitignore` 済み） |

### よく使うコマンド

```bash
pnpm art --dry-run                  # 一覧・プロンプト・概算費用のみ確認（課金なし）
pnpm art --selftest                 # API を呼ばず合成画像で加工パイプラインだけ確認
pnpm art --force                    # 全素材を作り直す（既存の SVG 版を上書き）
pnpm art --kind icon,site           # カテゴリ指定（icon / site / common）
pnpm art --only brand-mark,hero-area
pnpm art --derive-only              # API を呼ばず、既存マスターから favicon・OGP 背景などを再生成
```

認証は `scripts/art/generate.ts` 冒頭のコメント（Vertex AI または Gemini API キー）を参照してください。
