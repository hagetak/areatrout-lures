# 記事の自動生成と、PR コメントでの修正

mousepad.tokyo（`hagetak/tohtok` の PR #302）の仕組みを、このサイト（エリアトラウトルアー図鑑）用に移したものです。渓流ルアー図鑑（`hagetak/keiryu-lure-db`）と同じ作りです。
本数（とテーマ）を指定すると、記事の下書きが **1記事1本の PR** で届きます。
PR にコメントすると、AI が書き手の語り口で記事を直して同じ PR に push します。
文体は Secret の書き手のペルソナ・文体ガイドと `doc/writing/sites/`、ルアーの数値はファクトパック（`lib/articleFacts.ts`）だけを使います。

## 最初に1回だけ（Secret の登録）

このリポジトリは公開なので、書き手のペルソナと文体ガイドはリポジトリに置きません。Settings → Secrets and variables → Actions → New repository secret で次を登録してください。
- `WRITING_PERSONA`: 渓流ルアー図鑑（非公開）の `doc/writing/persona.md` の中身をそのまま（先頭の `<!-- 秘匿: … -->` の行も含めて）
- `WRITING_STYLE`: 同じく `doc/writing/style-guide.md` の中身
- `ARTICLE_FORBIDDEN_TERMS`（任意）: ほかに出したくない語をカンマ区切りで

未登録でも動きますが、語り口は一般的なです・ます調になります。

## 使い方

1. GitHub → Actions → **Content: Generate Articles** → Run workflow
   - `count`: 本数（1〜10）
   - `theme`: テーマ（任意）。例「放流直後」「スレた午後」「スプーンの重さ」。テーマから N 本の別々の切り口に広げます。空ならルアーデータから選びます
   - `web_search`: 一般論・調べた内容のまとめにウェブ検索を使う（既定 ON。ルアーの数値はデータだけ）
   - `dry_run`: AI を呼ばずにプロンプトだけ作る（費用なし。Summary にプロンプトの先頭が出ます）
2. 記事ごとに PR（ブランチ `articles/<slug>`、ラベル `記事自動生成`）ができます。bot が作った PR なので、CI は PR 画面の **Approve and run** を押すと動きます。
3. PR にコメントすると直ります（オーナーのコメントだけ。`/skip` で始めると反応しない）。
   - 体験メモ:「これは3年使ってる。放流直後によく投げる」→ 文章に広げて入れる（書いていない釣果・回数・釣り場の名前は足さない）
   - 指示:「導入を短く」「結論を先に」→ その通りに直す
   - 行コメントにすると、その箇所を中心に直す
4. 公開するときは PR に `/publish` とコメントする（`draft: false`・`reviewedAt` 設定・`<!-- 一次体験` 目印の削除をして push されます）か、手動で編集してからマージ。

## 仕組み

| ファイル | 役割 |
|---|---|
| Secret `WRITING_PERSONA` | 書き手のプロフィール（全サイト共通。**このリポジトリは公開なのでファイルに置かない**） |
| Secret `WRITING_STYLE` | 文体ガイド（全サイト共通。同じくファイルに置かない） |
| Secret `ARTICLE_FORBIDDEN_TERMS` | 記事・詳細ページに出さない語（書き手の名前・ブログなど。カンマ区切り。任意。ペルソナの `<!-- 秘匿: … -->` 行と合わせて使う） |
| `lib/secretTerms.ts` | 出さない語のチェック。入っていたら生成は書き直し、PR コメント修正は書き出さず、詳細ページは書き出さず、ビルドは止める。ログや PR には語そのものを出さない |
| `doc/writing/sites/areatrout-lures.md` | このサイトでの顔・読者・書けないこと・記法（文体ガイドより優先） |
| `lib/articles.ts` / `lib/markdown.ts` / `lib/frontmatter.ts` | 記事の読み込み（必須項目・日付・存在しないルアー slug はビルドエラー）と、生 HTML を使わない Markdown |
| `app/articles/` | 記事一覧と記事ページ。記事末尾に関連ルアーのカード、ルアー詳細から記事へのリンク（`src/components/ArticleLinks.tsx`） |
| `lib/articleBrief.ts` | 記事ブリーフ（記事の設計図）の型と検証 |
| `lib/articleFacts.ts` | ファクトパック。ルアーの項目は `pnpm run catalog` と同じ `lureLine` から作る |
| `lib/articleQuality.ts` | 品質ガード（字数・見出し・既存記事との類似・一次体験の目印） |
| `lib/articleAiScore.ts` | AI っぽさの点数（テストあり。tohtok と同じ） |
| `lib/articleTemplates.ts` | 記事の流れ・書き出し・締めの型と選び方（テストあり） |
| `lib/articleWriter.ts` | プロンプト組み立て・記事案の検証と重複排除・Markdown の組み立て・修正の適用（テストあり）。サイトの説明は先頭の `SITE_PROFILE` |
| `scripts/articles/topics.ts` | テーマ → 記事案 N 本（`tmp/articles/briefs.json`） |
| `scripts/articles/generate.ts` | 記事案 → 下書き。読み込み検証・品質チェック・AI っぽさの採点と書き直し |
| `scripts/articles/revise.ts` | PR コメント → 記事の修正 |
| `scripts/articles/publish.ts` | PR コメント `/publish` → `draft: false`・`reviewedAt` 設定・`<!-- 一次体験` 削除 |
| `scripts/articles/quality.ts` | 全記事の品質チェック（`pnpm exec tsx scripts/articles/quality.ts`） |
| `scripts/articles/gemini.ts` | Gemini 呼び出し（Vertex AI）と概算費用 |
| `.github/workflows/content-articles.yml` | 記事案 → 記事ごとにジョブ → PR |
| `.github/workflows/content-article-revise.yml` | PR コメント → 修正 → push → 返信 |
| `scripts/batch_enrich_lures.ts` + `scripts/editorial_persona.md` | ルアー・メーカー詳細の生成。上の Secret とサイト設定も読み込む。口調の部分（ルアー: こんな人におすすめ・注意点・相性の良いシチュエーション、メーカー: ラインナップの選び方・評判）だけ AI っぽさを採点し、70 点未満なら1回だけ書き直す。事実の部分は採点しない。届かなかったものは Actions の Summary に一覧で出す（`ENRICH_VOICE_MIN_SCORE`・`ENRICH_VOICE_CHECK=false`） |

品質の担保:
- **AI っぽさの点数**（0〜100、高いほど人が書いた文章に近い）: 合格は 70 点（`ARTICLE_MIN_SCORE`）。届かなければ指摘を付けて書き直し（最大3回、`ARTICLE_MAX_ATTEMPTS`）、一番点の高いものを PR にする。届かなかった PR はタイトルに ⚠。点数は PR 本文とコメント修正の返信に出る。
- **品質ガード**: 字数・見出し・既存記事との類似・一次体験の目印。ワークフローでも全記事に通す。
- **文体チェック**: 書けない表現（価格・最強・必ず釣れる など）・体験や釣果の断定っぽい言い回しを PR 本文に警告。

記事の流れ: 「結論ファースト」「迷いから入る」「よくある失敗と対策」「使う場面別」「Q&A 形式」「コラム」「数字から読み解く」の7つから、記事の種類に合うものを、同じ実行の中でなるべく被らないように選ぶ。書き出し（5通り）・締め（5通り）もずらす。

参考にしたページ: ウェブ検索で参照したページの URL を PR 本文に残す（本文には書かない）。調べた感想は「レビューだと〜という声が多い」＋書き手の見立ての形で、少しだけ入れる。

重複を避ける仕組み: 既存記事の slug・ルアーの組み合わせ、作成中の `articles/*` ブランチの slug、同じ実行内の案どうし。

## 費用の目安

`gemini-3.8-flash` で、記事案 1 回（ルアー一覧を渡すので入力が大きい）＋ 記事ごとに 1〜3 回。
各実行の Summary・PR 本文・返信コメントに、トークン数と概算費用（検索の分は目安）が出ます。
GCP の設定（`GCP_WORKLOAD_IDENTITY_PROVIDER`・`GCP_AGENT_SERVICE_ACCOUNT` か `GCP_VIDEO_SERVICE_ACCOUNT`・`GCP_PROJECT_ID`・`CONTENT_GEMINI_LOCATION`）は `content-batch-lures.yml` と同じものを使います。

## PR で CI が動かない件

`GITHUB_TOKEN` で作った PR と push では、ほかのワークフロー（`ci-check.yml`）が自動では動きません（GitHub の仕様）。
PR 画面の **Approve and run** を押せば動きます。押さずに動かしたいときは、Secret `ARTICLE_PR_TOKEN` に fine-grained PAT（このリポジトリだけ、Contents・Pull requests: Read and write）を入れると、PR の作成と修正の push にそれを使います。
返信コメントは常に `GITHUB_TOKEN`（bot 名義）で書きます（PAT だとオーナー名義になり、自分の返信に反応するため）。

## ほかのサイトへ移すとき

`hagetak/tohtok` の `doc/article-automation.md` の「他のサイトへの移し方」と同じです。このリポジトリと渓流ルアー図鑑（`hagetak/keiryu-lure-db`）は同じ形なので、違うのは `doc/writing/sites/<site>.md`、`lib/articleWriter.ts` の `SITE_PROFILE`、`lib/articleTemplates.ts` の場面・数字の例、ワークフローの `ARTICLE_SITE` だけです。
