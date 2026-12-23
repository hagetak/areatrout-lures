# Gemini / Vertex AI 設定

Firebase Hosting・ドメイン・Secrets の全体的なセットアップ手順は [README](../README.md#サーバー構築初回セットアップ) を参照してください。ここには AI バッチ固有の補足をまとめます。

## Vertex AI（GitHub Actions・現行）

`content-batch-lures.yml` / `content-discover-lures.yml` / `agent-issue-to-pr.yml` は、ショート動画・ai-ask と同じ GCP プロジェクトの **Vertex AI** を **Workload Identity 連携**（鍵ファイルなし）で呼びます。
AI Studio の Tier 1 は入力トークンが 1 分 200 万までで、issue-to-pr のエージェントが 429 で止まりやすかったため移行しました。

- 使う Variables: `GCP_PROJECT_ID` / `GCP_WORKLOAD_IDENTITY_PROVIDER` / `GCP_VIDEO_SERVICE_ACCOUNT`（動画・ai-ask と同じサービスアカウント。Vertex AI ユーザー権限は付与済み）。追加の設定は不要
- issue-to-pr では AI が任意のコマンドを実行でき、このサービスアカウントの権限（動画バケットの読み書きなど）も使える状態になる。分けたくなったら `roles/aiplatform.user` だけのサービスアカウントを作り、Variable `GCP_AGENT_SERVICE_ACCOUNT` に設定すると優先される

## Google AI Studio（手元で動かすとき）

Actions では `GEMINI_API_KEY` を使いません。手元でバッチを試すときだけ使います。

### ローカルからバッチを試す場合（Google AI Studio）
```bash
export GEMINI_API_KEY="<your-gemini-api-key>"
BATCH_MODE=specify TARGET_LURES="Smith D-Incite,Jackson Meteora" pnpm exec tsx scripts/batch_enrich_lures.ts
```

### 手元から Vertex AI で試す場合
`gcloud auth application-default login` の後、`USE_VERTEXAI=true GCP_PROJECT_ID=<id> pnpm batch`（リージョンは `GCP_LOCATION`、既定 `global`）。
