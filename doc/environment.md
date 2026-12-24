# 環境変数・Secrets・リポジトリ設定

開発環境と GitHub Actions を動かすために必要な設定の一覧です。**値そのものはこのリポジトリに書かないこと。**

## 早見表

| 名前 | 種類 | 必須 | 用途 / 使う場所 | 取得元 |
|---|---|---|---|---|
| `GEMINI_API_KEY` | `.env.local`（GitHub には登録しない） | 任意 | Actions では使わない（Gemini を使うワークフローはすべて Vertex AI）。手元で `pnpm batch` などを動かすときだけ | [Google AI Studio](https://aistudio.google.com/apikey) |
| `RAKUTEN_APP_ID` | Secret | 任意 | maintenance-sync-affiliates | [楽天ウェブサービス](https://webservice.rakuten.co.jp/) |
| `RAKUTEN_ACCESS_KEY` | Secret | 任意 | maintenance-sync-affiliates | 同上 |
| `NEXT_PUBLIC_SITE_URL` | Variable | ✅ | 正規 URL（sitemap / JSON-LD / OGP、楽天 API の Referer の既定値） | `https://areatrout.jp`（`https://` 付きで登録。無くても補う） |
| `NEXT_PUBLIC_ADSENSE_CLIENT_ID` | Variable | 任意 | AdSense タグ（`ca-pub-...`） | AdSense 管理画面 |
| `NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG` | Variable | 任意 | Amazon リンクの `tag=`（ビルド時とバッチの両方で使用） | Amazon アソシエイト |
| `NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID` | Variable | 任意 | 楽天アフィリエイト ID（ビルド時とバッチの両方で使用） | 楽天アフィリエイト |
| `NEXT_PUBLIC_CF_BEACON_TOKEN` | Variable | 任意 | Cloudflare Web Analytics のビーコン。空ならスクリプトを出さない。購入リンクのクリック数は、GA4 か Cloudflare Zaraz を入れたときだけ送られる（Web Analytics 単体ではクリックを数えられない） | Cloudflare ダッシュボード > Web Analytics > サイトを追加 > JS スニペットの `token` |
| `NEXT_PUBLIC_CONTACT_FORM_URL` | Variable | 任意 | お問い合わせ（Google フォーム） | Google フォーム |
| `RAKUTEN_REFERER` | Variable | 任意 | 楽天 API の Referer（未設定なら `NEXT_PUBLIC_SITE_URL/`） | 楽天アプリに登録した URL |
| `GCP_PROJECT_ID` | Variable | ✅（AI 機能） | Gemini を使うワークフローすべて（video-* / agent-* / content-*。Vertex AI） | [doc/short-video.md](short-video.md) |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Variable | ✅（AI 機能） | 同上。GitHub Actions から GCP に入る連携（鍵ファイルなし） | 同上 |
| `GCP_VIDEO_SERVICE_ACCOUNT` | Variable | ✅（AI 機能） | 同上。動画と質問（ai-ask）で同じサービスアカウントを使う。issue-to-pr / content-* もこれを使う | 同上 |
| `GCP_AGENT_SERVICE_ACCOUNT` | Variable | 任意（未設定） | 設定すると agent-issue-to-pr / content-* はこちらを使う（動画用と分けたくなったとき用） | [Gemini / Vertex AI 設定](firebase_setup_guide.md) |
| `AGENT_GEMINI_MODEL` / `AGENT_GEMINI_LOCATION` | Variable | 任意 | agent-issue-to-pr のモデル（既定 `gemini-3.8-flash`）/ リージョン（既定 `global`） | — |
| `CONTENT_GEMINI_LOCATION` | Variable | 任意 | content-batch-lures / content-discover-lures のリージョン（既定 `global`。モデルは実行時に選ぶ） | — |
| `GCS_VIDEO_BUCKET` | Variable | 任意 | ショート動画の保存先・素材ライブラリ | 同上 |
| `GDRIVE_VIDEO_FOLDER` | Variable | 任意 | 完成した動画をコピーする Google Drive のフォルダ名（空ならコピーしない） | [doc/short-video.md](short-video.md) |
| `GDRIVE_CLIENT_ID` / `GDRIVE_CLIENT_SECRET` / `GDRIVE_RCLONE_TOKEN` | Secret | Drive にコピーするとき | video-generate の Drive へのコピー（rclone・scope `drive.file`） | 同上 |
| `ASK_GEMINI_MODEL` | Variable | 任意 | ask-ai が使うモデル（既定 `gemini-3.8-flash`） | — |
| `GITHUB_TOKEN` | 自動 | — | PR 作成・コメント | GitHub が自動発行（登録不要） |

### Secret と Variable の分け方

- **Secret**: 漏れると悪用されるもの（API キー、サービスアカウント鍵）。ログでもマスクされる。
- **Variable**: 公開されても問題ないもの。`NEXT_PUBLIC_*` はビルド時に HTML / JS に埋め込まれて誰でも見られるため、**秘密の値を `NEXT_PUBLIC_` で始まる名前にしてはいけない**。
- アフィリエイト ID / タグはリンクの URL に含まれる公開情報なので Variable で管理し、ビルドとバッチで同じ値を使い回す。

> **注意**: `NEXT_PUBLIC_*` は **Variable** として登録すること。Secret として登録してもワークフローは `vars.*` を読むため反映されない（お問い合わせフォームが「準備中」のままになる原因）。
>
> Variable を変更したら、Actions → `CI: Check & Deploy` → **Run workflow**（`main`）で再デプロイする。

### 登録コマンド（gh CLI）

```bash
# Secret（値は対話入力。シェル履歴に残さない）
gh secret set CLOUDFLARE_API_TOKEN

# Variable
gh variable set NEXT_PUBLIC_SITE_URL --body "https://areatrout.jp"

# 確認
gh secret list && gh variable list
```

## リポジトリ設定（GitHub の Settings 画面）

| 設定 | 値 | 理由 |
|---|---|---|
| Actions → General → Workflow permissions | **Read repository contents**（現状のまま） | 各ワークフローで `permissions:` を個別に宣言している |
| Actions → General → **Allow GitHub Actions to create and approve pull requests** | **ON（必須）** | batch / discover / sync / issue-to-pr が `GITHUB_TOKEN` で PR を作るため。OFF だと PR 作成ステップで失敗する |
| Actions → General → Require actions to be pinned to a full-length commit SHA | ON 推奨 | 全 Action を SHA 固定済み。今後の追加時に固定漏れを防ぐ |
| Branches → `main` の保護ルール | 推奨 | PR 必須、`Typecheck, Lint, Test, Build & Deploy`（`ci-check.yml`）のステータスチェック必須、force push 禁止 |
| Issue ラベル `ai-dev` | 作成済み | issue-to-pr の起動トリガー |

`ai-dev` ラベルは Gemini に `contents: write` 権限で実装させる起動スイッチです。ラベルを付けられるのは Triage 以上の権限を持つ人だけなので、コラボレーターを追加するときは注意してください。

## ローカル開発環境

| ツール | バージョン | 設定場所 |
|---|---|---|
| Node.js | 26.14.0 | `.node-version` / `mise.toml` |
| pnpm | 12.18.0 | `package.json` の `packageManager`（`corepack enable` で有効化） |

### `.env.local`

```bash
cp .env.example .env.local   # 必要な値だけ埋める（.env.local は .gitignore 済み）
```

- `pnpm dev` / `pnpm run build`: Next.js が `.env.local` を自動で読み込む。サイトの表示確認だけなら**何も設定しなくても動く**（広告やアフィリエイトタグが出ないだけ）。
- バッチスクリプト: `pnpm batch` / `pnpm sync:affiliates` が `.env.local` を読み込む（`tsx --env-file-if-exists`）。

```bash
# 例: 指定ルアーを調査・生成（GEMINI_API_KEY か、USE_VERTEXAI=true と GCP_PROJECT_ID が必要。API 料金が発生する）
BATCH_MODE=specify TARGET_LURES="Smith D-Incite" MAX_ITEMS=1 pnpm batch

# 例: 楽天 API の検索テストのみ（ファイルは更新しない）
DRY_RUN=true MAX_LURES=3 pnpm sync:affiliates
```

### バッチの実行パラメーター

ワークフローの入力値と対応する変数です。秘密情報ではないので、実行時にコマンドラインで渡します。

| 変数 | スクリプト | 内容 |
|---|---|---|
| `BATCH_MODE` | batch | `specify` / `refresh_incomplete` / `refresh_existing` / `discover` |
| `TARGET_BRANDS`, `TARGET_LURES` | batch | カンマ区切り（specify 用） |
| `REFRESH_SCOPE` | batch | `lures` / `brands` / `both` |
| `MAX_ITEMS`, `STALE_DAYS` | batch | 件数の上限、更新をスキップする日数 |
| `GEMINI_MODEL`, `ALLOW_MODEL_DOWNGRADE` | batch | 使用モデル、下位モデルでの上書きを許可するか |
| `DRY_RUN` | batch / sync | `true` でファイルを更新しない |
| `ONLY_MISSING`, `MAX_LURES`, `SYNC_TARGET_LURES` | sync | 楽天 API 同期の対象 |
| `USE_VERTEXAI`, `GCP_PROJECT_ID`, `GCP_LOCATION` | batch | Vertex AI で呼ぶ（Actions では `true`・既定リージョン `global`）。未指定なら `GEMINI_API_KEY` |
| `NEXT_PUBLIC_BUILD_DATE` | build | 「新作」判定の基準日。未設定ならビルド日（JST） |

## 鍵の管理ルール

- サービスアカウントの JSON キーは、Secret に登録したらローカルから削除する。
- 鍵が漏れた疑いがあるとき:
  1. 発行元（GCP / AI Studio / 楽天）で鍵を無効化する。
  2. 新しい鍵を発行し、`gh secret set` で上書きする。
- Gemini API キーには、AI Studio / GCP 側で利用上限（クォータ・予算アラート）を設定しておく。issue-to-pr やバッチが暴走したときの請求額を抑えるため。
