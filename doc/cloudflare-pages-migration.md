# Cloudflare Pages 移行・運用ガイド（`keiryu-lure-db` / `tohtok` 共通）

Firebase Hosting（Spark 無料枠: 10 GB/月・日次 360 MB 超過で配信停止）から、静的転送量・リクエスト無制限の **Cloudflare Pages** へ無停止で移行する手順です。

> [!NOTE]
> GCP 側のショート動画生成（Vertex AI / Cloud Storage / WIF）や `ask-ai` は一切影響を受けずそのまま動きます。

---

## 1. リポジトリ側の構成（実装済み）

| ファイル | 役割 |
|---|---|
| `public/_redirects` | 旧スラッグ → 正規 URL の 301 リダイレクト定義（ビルド時に `out/_redirects` へ自動コピー） |
| `public/_headers` | キャッシュ・セキュリティヘッダー定義（`! Cache-Control` で上書き）＋ `*.pages.dev` への `X-Robots-Tag: noindex` 付与 |
| `.github/workflows/ci-check.yml` | チェック・ビルドを1回行い、PR では**プレビュー環境デプロイ**＋PR コメントにプレビュー URL を投稿／更新、`main` へのマージ（および手動実行）では本番デプロイ |
| `.github/workflows/deploy-preview-cleanup.yml` | PR クローズ時（マージ・クローズ両方）に、そのブランチのプレビュー環境を Cloudflare Pages API で自動削除＋PR コメントを更新 |

### PR プレビュー環境について（追加設定は不要）
- Direct Upload（`wrangler pages deploy`）に `--branch=${{ github.head_ref }}` を渡すだけで、**本番ブランチ（`main`）以外のブランチは自動的に Preview 環境**として発行されます。
- PR に以下の 2 つの URL が自動コメントされます（push するたびに同じコメントが上書き更新されます）：
  - **プレビュー URL（コミット固定）**: `https://<hash>.<project>.pages.dev`
  - **ブランチ固定 URL**: `https://<branch-slug>.<project>.pages.dev`
- `public/_headers` で `*.pages.dev` に `X-Robots-Tag: noindex` を付けているため、プレビュー URL が Google にインデックスされる心配はありません。
- Cloudflare 側の Git 連携機能は**使わない**構成（GitHub Actions から Direct Upload）なので、GitHub Repository Variables（`NEXT_PUBLIC_*`）を Cloudflare 側に二重管理する必要がなく、Cloudflare の月間ビルド回数上限（500 回）も消費しません。

---

## 2. Cloudflare 管理画面・GitHub 側の設定手順（20〜30 分）

### Step 1: Cloudflare Pages プロジェクトを作成（CLI 推奨）
ローカルで `wrangler` がログイン済みなら、管理画面を開かずに 1 コマンドで作成できます（Wrangler 4.x で Workers への委譲を避けるため、作成時のみ `--force` を付けます）：
```bash
npx --yes wrangler pages project create keiryu-lure-db --production-branch=main --force
```
（初回デプロイ確認もそのまま CLI で可能：`npx --yes wrangler pages deploy out --project-name=keiryu-lure-db --branch=main --commit-dirty=true`）

管理画面から作る場合は **Workers & Pages → Create → Pages → Upload assets（Direct Upload）** で `keiryu-lure-db`（Production branch: `main`）を作成します。

### Step 2: API トークンを発行
1. Cloudflare 右上アイコン → **My Profile** → **API Tokens** → **Create Token**（`https://dash.cloudflare.com/profile/api-tokens`）
2. **Create Custom Token** で最小権限を設定：
   - **Account** → **Cloudflare Pages** → **Edit**
   - （複数サイト共通のトークン 1 つで `keiryu-lure-db` と `tohtok` の両方に使えます）
3. Account ID は `npx --yes wrangler whoami` で確認できます

### Step 3: GitHub Secrets（＋必要なら Variables）を登録（CLI 推奨）
```bash
gh secret set CLOUDFLARE_ACCOUNT_ID --repo hagetak/keiryu-lure-db --body <ACCOUNT_ID>
gh secret set CLOUDFLARE_API_TOKEN --repo hagetak/keiryu-lure-db
```
プロジェクト名を既定値 `keiryu-lure-db` から変える場合（または `tohtok` へ移植する場合）は Variable も設定：
```bash
gh variable set CLOUDFLARE_PAGES_PROJECT --repo hagetak/<repo> --body <project-name>
```

> [!TIP]
> Secrets を登録するまでは Cloudflare デプロイステップは自動スキップされるため、既存の Firebase Hosting と並行して安全に PR をマージできます。

### Step 4: 動作確認（DNS 切替前）
1. Actions タブ → **CI: Check & Deploy** → **Run workflow**（`main`）を手動実行
2. `https://<project>.pages.dev/` を開き、以下を確認：
   - トップページ・ルアー詳細・メーカー詳細が表示されること
   - 旧スラッグ（例: `/lures/woodream-arbor-40s/`）が `301` で正規 URL へ転送されること
   - `curl -I https://<project>.pages.dev/` で `x-robots-tag: noindex`、`strict-transport-security` 等のヘッダーが付いていること
   - `curl -I https://<project>.pages.dev/images/lures/...` の `cache-control` が `public, max-age=86400` のみ（`max-age=0` と重複していないこと）

### Step 5: カスタムドメイン切替（無停止）
1. Cloudflare Pages プロジェクト → **Custom domains** → **Set up a custom domain** → `keiryu-lure.com` を追加
2. 画面の案内に従い、DNS を切替：
   - **おすすめ**: ドメインのネームサーバーを Cloudflare DNS（無料）へ移管し、Apex ドメインの CNAME Flattening を自動適用
   - 外部 DNS のまま使う場合は、案内された CNAME / TXT レコードを設定
3. SSL 証明書が **Active** になり、`https://keiryu-lure.com/` のレスポンスヘッダーに `server: cloudflare` が返ることを確認
   - ※ **Bot Fight Mode** などの強いチャレンジ設定は **OFF（デフォルトのまま）** にしてください（Googlebot / AdSense クローラ遮断防止）
4. `curl -I https://keiryu-lure.com/` で **`x-robots-tag: noindex` が付いていないこと** を確認（カスタムドメインには付かない設計）

### Step 6: Firebase Hosting の後片付け（切替完了後）
切替後 1〜2 日問題なければ以下をクリーンアップ：
1. Firebase Console → Hosting → カスタムドメイン `keiryu-lure.com` の接続を解除
2. リポジトリから以下を削除：
   - `.github/workflows/firebase-hosting-merge.yml`
   - `.github/workflows/firebase-hosting-pull-request.yml`
   - `firebase.json`
3. GitHub Secrets から `FIREBASE_SERVICE_ACCOUNT_KEIRYU_LURE_DB` を削除（2026-12-22 削除済み）

---

## 3. `hagetak/tohtok` へ同じ仕組みを移植するときの差分

1. `public/_headers`: **そのままコピー可能**（ドメイン非依存）
2. `public/_redirects`: `tohtok` の `firebase.json` に `redirects` があれば同様に転記（無ければ不要）
3. `.github/workflows/ci-check.yml`（デプロイのステップ）:
   - ビルド時の `NEXT_PUBLIC_*` 環境変数を `tohtok` 側の `firebase-hosting-merge.yml` に合わせる
   - `--project-name=${{ vars.CLOUDFLARE_PAGES_PROJECT || 'tohtok' }}` に書き換える
4. `.github/workflows/agent-issue-to-pr.yml`: `PROTECTED` に `public/_redirects public/_headers` を追加
5. GitHub Secrets に同じ `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` を登録し、Step 1〜6 を実施
