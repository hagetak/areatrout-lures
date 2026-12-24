# SNS 素材（エリアトラウトルアー図鑑）

`pnpm art` で作る SNS 用の画像の一覧です。まだ作っていないので、このフォルダには画像が入っていません。

- 背景・ハイライトカバーは画像生成 AI で、**文字なし**で作ります。
- 文字入りの版（X のヘッダー・YouTube のバナー・縦動画のエンドカード）は、文字なしの背景にサイト名とドメインを Chrome で描いて重ねます。AI に日本語を描かせないので、文字は崩れません。文言は `scripts/art/postprocess.ts` の `SNS_TEXT` にあります。
- プロフィール画像は、サイトのブランドアイコン（`brand-mark`）から作ります。

## 作り方

```bash
pnpm art --dry-run                          # 作る素材とプロンプト、概算費用を見るだけ
pnpm art --kind sns,highlight               # SNS 素材と Instagram ハイライトカバーを作る（未作成のものだけ）
pnpm art --only yt-banner-clean --force     # 1枚だけ作り直す
pnpm art --derive-only                      # AI を呼ばず、今ある画像からプロフィール画像・各サイズ・文字入り版だけ作り直す
pnpm art --derive-only --no-compose         # 文字入り版の合成（Chrome が要る）を省く
```

文字入り版の合成には Chrome が要ります。見つからないときは `CHROME_PATH` で場所を指定します（見つからなくても、ほかの素材は作られます）。

## X

| ファイル | サイズ | 用途 |
|---|---|---|
| `assets/sns/x/x-avatar.png` | 400×400 | プロフィール画像 |
| `assets/sns/x/x-header.png` | 1500×500 | ヘッダー（文字入り。左下のアイコンと重ならない配置） |
| `assets/sns/x/x-header-clean.png` | 1500×500 | ヘッダー（文字なし） |
| `assets/sns/x/x-post-template.png` | 1200×675 | 告知・新着・比較の投稿に使う 16:9 の背景 |

## YouTube

| ファイル | サイズ | 用途 |
|---|---|---|
| `assets/sns/youtube/yt-avatar.png` | 800×800 | チャンネルアイコン |
| `assets/sns/youtube/yt-banner.png` | 2560×1440 | チャンネルバナー（文字入り。中央 1546×423 のセーフエリアに配置） |
| `assets/sns/youtube/yt-banner-clean.png` | 2560×1440 | チャンネルバナー（文字なし） |
| `assets/sns/youtube/yt-watermark.png` | 150×150 | 動画の右下に出すブランドの透かし（角丸の透過 PNG） |
| `assets/sns/youtube/yt-thumb-bg-16x9.png` | 1280×720 | 通常動画のサムネイルの背景（左2/3に文字とルアーを置く） |
| `assets/sns/youtube/yt-shorts-cover-bg.png` | 1080×1920 | Shorts のカバー・背景（9:16） |

## Instagram

| ファイル | サイズ | 用途 |
|---|---|---|
| `assets/sns/instagram/ig-avatar.png` | 1080×1080 | プロフィール画像 |
| `assets/sns/instagram/ig-feed-bg-4x5.png` | 1080×1350 | フィード投稿・カルーセル表紙の背景（4:5） |
| `assets/sns/instagram/ig-story-bg-9x16.png` | 1080×1920 | ストーリーズ・リールのカバー（9:16） |
| `assets/sns/instagram/ig-highlight-spoon.png` | 1080×1080 | ハイライトカバー「スプーン」 |
| `assets/sns/instagram/ig-highlight-plug.png` | 1080×1080 | ハイライトカバー「クランク・プラグ」 |
| `assets/sns/instagram/ig-highlight-pond.png` | 1080×1080 | ハイライトカバー「釣り場・ポンド」 |
| `assets/sns/instagram/ig-highlight-color.png` | 1080×1080 | ハイライトカバー「カラー・ローテーション」 |

## TikTok

| ファイル | サイズ | 用途 |
|---|---|---|
| `assets/sns/tiktok/tiktok-avatar.png` | 1080×1080 | プロフィール画像 |
| `assets/sns/tiktok/tiktok-cover-bg-9x16.png` | 1080×1920 | 動画のカバー（9:16） |
| `assets/sns/tiktok/tiktok-endcard-9x16.png` | 1080×1920 | 縦動画のエンドカード（文字入り。上部と下部35%の UI を避けた配置） |
