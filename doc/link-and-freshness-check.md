# リンク切れ・データ鮮度チェックの運用ガイド

本ドキュメントは、掲載情報の陳腐化および外部リンクのリンク切れを防止し、図鑑サイトとしての信頼性を維持するための定期点検自動化システム（スクリプト・GitHub Actions ワークフロー・誤検知除外設定）の仕様と運用手順を定めます。

---

## 1. 目的と概要

- **目的**: 外部公式サイトのURL変更・廃止、および長期間未確認のまま陳腐化したルアー/メーカーデータを早期に検知し、品質を維持する。
- **基本方針**:
  - 定期チェックにより Markdown レポートを自動生成する。
  - **自動修正は行わない**（公式サイトの移転や廃番を人間の目で正しく判断して修正するため）。
  - リンク切れが検出された場合は、GitHub Issue を自動起票してメンテナに通知する。
  - WAFやBot対策によるアクセス拒否等の誤検知を防ぐため、柔軟な「除外リスト」を完備する。

---

## 2. 定期実行ワークフロー（オーナーが手で追加する）

`.github/` は自動の PR では変更しないため、定期実行はまだ入っていない。入れるときは、次の内容で `.github/workflows/maintenance-check-freshness.yml` を作る。

- **定期実行**: 毎週月曜 05:00 JST（日曜 20:00 UTC）
- **手動実行**: Actions タブ → この workflow → Run workflow
- リンク切れがあると、ラベル `link-check` の Issue を1つ作る（開いた Issue があれば、そこにコメントを足す）。ラベルは先に作っておく。
- レポートは Step Summary と Artifacts（30日保持）に残る。

```yaml
name: "Maintenance: Check Links & Freshness"

on:
  workflow_dispatch:
    inputs:
      limit_links:
        description: '検査するリンク数の上限（空欄なら全件）'
        required: false
        default: ''
  schedule:
    - cron: '0 20 * * 0' # 毎週月曜 05:00 JST

jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      issues: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - name: Setup Node.js, pnpm and caches
        uses: ./.github/actions/setup

      # リンク切れがあると終了コード 1 になる（--fail-on-broken）。レポートは Step Summary にも自動で書かれる
      - name: Check links and freshness
        id: check
        continue-on-error: true
        env:
          LIMIT: ${{ inputs.limit_links }}
        run: |
          ARGS="--output report.md --issue-output issue.md --fail-on-broken"
          if [ -n "$LIMIT" ]; then ARGS="$ARGS --limit $LIMIT"; fi
          pnpm exec tsx scripts/check_links_and_freshness.ts $ARGS

      - uses: actions/upload-artifact@v4
        with:
          name: data-freshness-and-links-report
          path: report.md
          if-no-files-found: ignore
          retention-days: 30

      - name: Open or update the issue
        if: steps.check.outcome == 'failure' && hashFiles('issue.md') != ''
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          NUMBER=$(gh issue list --label link-check --state open --json number --jq '.[0].number')
          if [ -n "$NUMBER" ]; then
            gh issue comment "$NUMBER" --body-file issue.md
          else
            gh issue create --title "リンク切れの点検結果" --label link-check --body-file issue.md
          fi
```

`actions/upload-artifact` のバージョンは、ほかのワークフローと同じ固定の書き方（コミット SHA）にそろえてから入れる。

---

## 3. 鮮度（最終確認日）フィールドとレポート

### スキーマ仕様 (`lastUpdatedAt`)
`data/brands.json` および `data/lures.json` の各エントリに ISO 8601 形式で記録します。

```typescript
// Brand / Lure 共通
lastUpdatedAt?: string; // 例: "2026-12-23T00:00:00.000Z" または "2026-12-23"
```

### レポート内容
スクリプト実行時、全データの `lastUpdatedAt` が集計され、以下のレポートが出力されます：
1. **全体統計**: 総件数、平均経過日数、最古・最新更新日、未設定件数
2. **鮮度分布**: 30日以内 / 31〜90日 / 91〜180日 / 180日超 / 未設定 の件数（区切りは `FRESHNESS_BUCKET_DAYS`、「要確認」は `DEFAULT_STALE_THRESHOLD_DAYS` で変えられる）
3. **優先確認データ TOP 20（古い順）**:
   - 最終確認日が未設定または古い順にソートして一覧表示
   - 90日以上経過しているものは「⚠️ 要確認」と判定

### データ更新時の運用手順
公式サイトやカタログでスペック・現行状況を確認した際は、該当のルアーまたはメーカーの `lastUpdatedAt` を当日の日付（ISO 8601）に更新してPRを作成してください。

---

## 4. 誤検知の除外リスト（False-Positive Ignore List）

### 設定ファイル
`data/link_check_ignore.json`

一部のECサイト（Amazonや楽天等）やSNS（X/Twitter, Instagram等）は、CI/CD環境からのBotアクセスに対して 403 Forbidden や 429 Too Many Requests、Bot認証ページ（Captcha）を返すため、誤検知の原因となります。

### 設定形式
```json
{
  "ignoredDomains": [
    "amazon.co.jp",
    "rakuten.co.jp",
    "twitter.com"
  ],
  "ignoredUrlPrefixes": [
    "https://www.amazon.co.jp/",
    "https://hb.afl.rakuten.co.jp/"
  ],
  "ignoredExactUrls": [
    "https://example.com/temporary-maintenance"
  ],
  "ignoredPatterns": [
    "^https?:\\/\\/([a-zA-Z0-9_-]+\\.)?amazon\\.co\\.jp"
  ],
  "ignoredStatusCodes": [403, 429]
}
```

- `ignoredDomains`: ホスト名で判定（サブドメインを含む）。
- `ignoredUrlPrefixes`: URLの前方一致で判定。
- `ignoredExactUrls`: 完全一致するURLを除外。
- `ignoredPatterns`: 正規表現パターンに合致するURLを除外。
- `ignoredStatusCodes`: 403 / 429 などのアクセス拒否コードをリンク切れ（エラー）とみなさず除外・スキップとして処理。

### 誤検知を発見した場合の対処
1. 起票されたIssueの該当URLを確認し、一般のブラウザから正常にアクセスできるか検証。
2. サイト固有のBot遮断・WAFによる誤検知と判明した場合は、`data/link_check_ignore.json` にドメインまたはURLプレフィックスを追加してPRを作成。

---

## 5. ローカル環境での実行方法

### 基本コマンド
```bash
# 全件チェックを実行し、レポートを出力
pnpm exec tsx scripts/check_links_and_freshness.ts

# テスト用にリンク数を5件に絞って実行
pnpm exec tsx scripts/check_links_and_freshness.ts --limit 5

# リンク切れが存在する場合に終了コード 1 で終了させる（CI用）
pnpm exec tsx scripts/check_links_and_freshness.ts --fail-on-broken

# 出力先ファイルを指定
pnpm exec tsx scripts/check_links_and_freshness.ts --output my_report.md --issue-output my_issue.md
```

### 利用可能なCLIオプション
| オプション | 引数 | 説明 |
|---|---|---|
| `--output` | `<path>` | Markdown レポートの出力先（デフォルト: `data_freshness_report.md`） |
| `--issue-output` | `<path>` | Issue 起票用 Markdown の出力先ファイルパス |
| `--ignore-config` | `<path>` | 除外設定 JSON ファイルのパス（デフォルト: `data/link_check_ignore.json`） |
| `--limit` | `<number>` | チェックするユニークリンク数の上限 |
| `--concurrency` | `<number>` | HTTPリクエストの並行数（デフォルト: `5`） |
| `--timeout` | `<ms>` | 1リクエストのタイムアウト時間（ミリ秒、デフォルト: `10000`） |
| `--fail-on-broken` | なし | リンク切れが1件以上ある場合に exit code 1 で終了 |
| `--include-affiliates` | なし | アフィリエイトリンクもチェック対象に含める |
| `--include-images` | なし | 画像出典元URLもチェック対象に含める |

### 単体テストの実行
```bash
pnpm exec tsx --test scripts/check_links_and_freshness.test.ts
```
