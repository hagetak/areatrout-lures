# エリアトラウトルアー図鑑 (`areatrout-lures`)

エリアトラウト（管理釣り場）向けの、スプーン・クランク・ミノー・バイブレーション（メタルバイブ）・ボトムプラグを横断比較できる検索・比較図鑑サイトです。
[渓流ミノー図鑑（hagetak/keiryu-lure-db）](https://github.com/hagetak/keiryu-lure-db) をもとに、データモデルとブランドをエリアトラウト向けに作り替えています。

- 本番: 未定（コード上の既定値は `https://areatrout-lure.com`。決まったら `NEXT_PUBLIC_SITE_URL` で上書きする）
- 収録方針: エリア専用設計の**既製品（メーカー通常ラインナップ・標準色）のみ**。オリカラ・限定色は扱わない（[doc/data_schema_rules.md](doc/data_schema_rules.md)）
- 今後の計画と進捗: [doc/integration.md](doc/integration.md)

## 構成

| 項目 | 内容 |
|---|---|
| フレームワーク | Next.js 16 (App Router) の静的エクスポート（`output: 'export'` → `out/`） |
| UI | MUI v9 |
| データ | `data/brands.json` / `data/lures.json` ＋ 詳細ページ本文 `data/content/`（DB・API サーバーなし）。初期データは各メーカー公式ページで確認したスペックのみ（本文は未生成） |
| ホスティング | Firebase Hosting（静的配信のみ） |
| CI/CD | GitHub Actions（PR → プレビュー、`main` マージ → 本番） |
| コンテンツ生成 | GitHub Actions + Gemini API（調査・記事生成・Issue 自動実装。すべて PR 経由） |

**セキュリティ方針**: 実行時のサーバー処理・DB・認証を持たない構成にして、攻撃面を最小化しています。データの更新はすべて「PR → レビュー → マージ → 再ビルド」で行います。

```
app/        ページ（App Router）。sitemap / OGP 画像もここで生成
src/        UI コンポーネント・フック
lib/        データ読み込み・検索・フィルター・アフィリエイト（*.test.ts はユニットテスト）
data/       ルアー・メーカーのマスターデータと詳細ページ本文（JSON）
scripts/    Gemini によるデータ生成・アフィリエイト同期バッチ
            short-video/ = Issue からショート動画を作る / ask/ = Issue の質問に AI が答える（ai-ask）
doc/        スキーマ定義・計画・Issue 下書き
```

## ローカル開発

前提: Node.js 26.14.0（`.node-version` / `mise.toml`）、pnpm 12（`package.json` の `packageManager`）

```bash
mise install            # Node.js（mise を使う場合）
corepack enable         # packageManager に指定された pnpm を有効化
pnpm install

pnpm dev                # 開発サーバー http://localhost:3000
pnpm test               # ユニットテスト
pnpm run lint
pnpm run build          # 静的エクスポート（out/）
pnpm batch              # Gemini バッチ（.env.local の GEMINI_API_KEY を使用。API 料金が発生する）
pnpm run catalog list   # ルアーを 1 件 1 行で一覧（list / brands / search / show / brand。AI エージェント向け）
pnpm sync:affiliates    # 楽天 API 同期
pnpm images:optimize    # public/images の画像を一括で縮小（手で画像を追加したとき）
```

本番相当の配信（ヘッダー・リダイレクト・404）を確認する場合:

```bash
pnpm run build && pnpm dlx firebase-tools@15.37.0 emulators:start --only hosting
# → http://localhost:5000
```

> `pnpm-workspace.yaml` の `minimumReleaseAge` により、公開から3日未満のパッケージは導入できません（サプライチェーン対策）。

## 環境変数・Secrets

一覧・登録方法・リポジトリ設定は [doc/environment.md](doc/environment.md) にまとめています。

- ローカル: `cp .env.example .env.local`。表示確認だけなら設定不要です。
- 本番 / CI: GitHub の Secrets（API キー・鍵）と Variables（`NEXT_PUBLIC_*` などの公開値）に登録します。
- **必須のリポジトリ設定**: Settings → Actions → General → 「Allow GitHub Actions to create and approve pull requests」を ON にしてください。OFF だと PR を作るワークフローが失敗します。

## サーバー構築（初回セットアップ）

### 1. Firebase Hosting

> 現在の配信は Cloudflare Pages（[doc/cloudflare-pages-migration.md](doc/cloudflare-pages-migration.md)）。以下は移行前の手順で、Secret `FIREBASE_SERVICE_ACCOUNT_KEIRYU_LURE_DB` はすでに削除済み。

1. [Firebase Console](https://console.firebase.google.com/) でプロジェクトを作成し、Hosting を有効化する（本リポジトリは `areatrout-lures`。`.firebaserc` を参照）。
2. Google Cloud Console → IAM → サービスアカウントでデプロイ用アカウントを作り、ロール **Firebase Hosting 管理者** を付与して、JSON キーを発行する（デプロイが権限エラーになる場合は **API キー閲覧者** を追加する）。
3. GitHub Secrets に `FIREBASE_SERVICE_ACCOUNT_KEIRYU_LURE_DB`（JSON キーの中身）を登録する。
   - `firebase init hosting:github` でも登録できますが、ワークフローファイルが上書きされます（SHA 固定などの設定が消える）。使った場合は `.github/workflows/` の変更を `git checkout` で戻してください。
4. 動作確認: PR を作ると、プレビュー URL が PR にコメントされる。`main` にマージすると本番に反映される。

配信設定は `firebase.json` にあります（HTML はキャッシュなし、`/_next/static` は immutable、末尾スラッシュへの 301、404、セキュリティヘッダー）。

### 2. カスタムドメイン（お名前.com → Firebase）

1. Firebase Console → Hosting → **カスタムドメインを追加** で `areatrout-lure.com` を追加する（`www.areatrout-lure.com` は apex へリダイレクト）。
2. 表示された **TXT（所有権確認）** と **A レコード** を、お名前.com の DNS レコード設定に登録する。既存の A レコード（パーキング）は削除する。
3. SSL 証明書の発行（数十分〜24時間）を待つ。
4. Variables の `NEXT_PUBLIC_SITE_URL` を `https://areatrout-lure.com` に変更し、Actions → `CI: Check & Deploy` → **Run workflow**（`main`）で再デプロイする。
5. お名前.com 側で **自動更新** と **ドメインロック** を ON にしておく。

### 3. 検索・広告

1. [Search Console](https://search.google.com/search-console) に **ドメインプロパティ** として登録し（DNS に TXT を追加）、`https://areatrout-lure.com/sitemap.xml` を送信する。
2. AdSense: サイトを追加し、`NEXT_PUBLIC_ADSENSE_CLIENT_ID` を設定する。`public/ads.txt` のパブリッシャー ID が自分のものか確認する。

### 4. 自動化ワークフロー

[doc/environment.md](doc/environment.md) の早見表に従って Secrets / Variables を登録し、リポジトリ設定を確認します。Gemini を使うワークフローは Vertex AI（GCP、Workload Identity 連携）で動くため、`GEMINI_API_KEY` は手元でスクリプトを動かすときだけ使います。

## 運用（GitHub Actions）

| ワークフロー | ファイル | 起動 | 内容 |
|---|---|---|---|
| Agent: Ask AI | `agent-ask-ai.yml` | Issue に `ai-ask` ラベル / コメント | 仕様・コードについての質問に AI が回答（読み取り専用） |
| Agent: Issue to PR | `agent-issue-to-pr.yml` | Issue に `ai-dev` ラベル | Issue 本文をプロンプトとして実装 → PR |
| CI: Check & Deploy | `ci-check.yml` | PR / `main` push / 手動 | typecheck / lint / test / build を1回行い、その成果物を Cloudflare Pages へデプロイ（PR はプレビュー、`main` は本番。fork・Dependabot の PR はデプロイしない） |
| CI: Short Video Smoke | `ci-short-video-smoke.yml` | PR（動画関連ファイル変更時） | GCP を使わないショート動画生成のスモークテスト |
| Content: Batch Enrich Lures | `content-batch-lures.yml` | 手動 | 指定ルアー・メーカーの調査とページ生成 → PR |
| Content: Discover Lures | `content-discover-lures.yml` | 手動 | 未登録のエリアトラウトルアーを発掘・追加 → PR |
| Deploy: Preview Cleanup (Cloudflare Pages) | `deploy-preview-cleanup.yml` | PR クローズ / 手動 | PR クローズ時に対象ブランチのプレビュー環境を自動削除 |
| Maintenance: Sync Affiliates | `maintenance-sync-affiliates.yml` | 手動 | Amazon / 楽天リンクの同期 → PR |
| Video: Generate Short Video | `video-generate.yml` | Issue に `video-slide` / `video-veo` ラベル / `/video` コメント | Issue からショート動画を生成。Issue 本文の一番上に「📊 現状」（点数・動画のリンク・次にやること）を自動で入れ、設定すれば Google Drive にもコピー |
| Video: Propose Short Videos | `video-propose.yml` | 手動 | ショート動画のテーマ提案・台本つき Issue 作成 |

- Issue は [doc/issues/](doc/issues/) の形式（目的 / 現状 / 手順 / 制約 / 完了条件 / スコープ外）で書くと、Gemini の実装精度が上がります。
- `.github/workflows/` の変更は `GITHUB_TOKEN` では push できないため、ワークフローの修正は手元で行ってください。
- Action は SHA で固定しています。更新は Dependabot（月1回）の PR で行います（`.github/actions/*` の中の Action も対象）。
- Node.js・pnpm の準備と依存のインストールは composite action `.github/actions/setup` にまとめ、Node.js 本体・pnpm ストア・Next.js のビルドキャッシュ（`.next/cache`）を `actions/cache` で使い回しています。AI が任意のコマンドを実行する `agent-issue-to-pr.yml` は、キャッシュを復元だけして保存しません（書き換えられたキャッシュが本番デプロイに使われないように）。
- Gemini を使うワークフロー（issue-to-pr・content-*・ai-ask・video-*）は Vertex AI で動きます。サービスアカウントはすべて `GCP_VIDEO_SERVICE_ACCOUNT` です（issue-to-pr・content-* だけ分けたい場合は Variable `GCP_AGENT_SERVICE_ACCOUNT` を設定すると優先されます）。
- issue-to-pr が途中で止まったときの再開: AI の作業時間は 15 分（`GEMINI_TIME_LIMIT_MIN`、ジョブ全体は 30 分）。時間切れ・エラーで止まると、途中までの差分と AI の進み具合のメモ（`.ai-progress.md`）を成果物 `ai-wip-issue-<番号>` に 7 日間保存し、Issue に知らせます。**`ai-dev` ラベルを外して付け直すと、保存した差分を当てて続きから再開します**（main が先に進んで当てられないときは最初から）。最初からやり直したいときは、その成果物を削除してから付け直してください。
- issue-to-pr の途中経過: 実行ログの「Run Gemini CLI」ステップに、AI が呼んだツールと経過時間、時間のかかった・失敗したツール、最後のトークン数が出ます。生のイベントは成果物 `gemini-log-*` に 7 日間残ります。検証で失敗したときやジョブが打ち切られたときも Issue にコメントします。
- issue-to-pr のトークン節約: Gemini CLI は起動時に `GEMINI.md`（`AGENTS.md` を取り込み、ルアー・メーカーのデータは `data/*.json` を丸ごと読まずに `pnpm run catalog` で引くよう指示）を読み、`.geminiignore` に書いたファイル（自動生成の `doc/lures.md`・`doc/brands.md`、音声・フォント、`pnpm-lock.yaml`）を読みません。`GEMINI.md`・`.geminiignore` は AI が変更できないファイルに入れています。

## AI に質問する（ai-ask）

IDE を開かずに、仕様・コード・運用について確認できます。Issue を「質問（AI が答える）」テンプレートで作る（`ai-ask` ラベルが付く）と、AI がリポジトリを読んで答えます。

- 続けて質問するときは、その Issue にコメントするだけ（何往復でも）。終わったら Issue を閉じる
- **読み取り専用**: コードの変更・PR の作成はしない。開発は `ai-dev` の Issue か IDE で
- AI は「ファイル一覧・検索・ファイルを読む・変更履歴」の道具で必要な所だけ読んでから答える（道具は最大 20 回。リポジトリ全体を毎回渡すより安い）。回答の `パス:行` は GitHub のリンクになる（その時点のコミットに固定）
- 読めるのは git で管理しているファイルだけ（`.env` などは除く）。質問できるのは管理者・共同編集者だけ
- Gemini は Vertex AI 経由（ショート動画と同じ GCP の設定・Workload Identity 連携。鍵ファイル・API キーなし）。費用は1回の回答あたり数円程度（コメントの下に使ったトークン数が出る）。仕組みは `scripts/ask/answer.ts`
- 移植元: hagetak/tohtok（PR #76）。違いは `scripts/ask/answer.ts` の `SYSTEM`・`REPO_URL` の既定値と、setup-node の版だけ

## ドキュメント

- [エンハンス計画・進捗](doc/integration.md)
- [環境変数・Secrets・リポジトリ設定](doc/environment.md)
- [データスキーマとルール](doc/data_schema_rules.md)
- [Gemini / Vertex AI 設定の詳細](doc/firebase_setup_guide.md)
- [ブランド・サイト素材まとめ](doc/art-assets.md)
- [メーカー一覧](doc/brands.md) / [ルアー一覧](doc/lures.md)
