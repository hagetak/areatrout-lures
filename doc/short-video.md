# ショート動画の生成

Issue に書いた狙い（と任意の台本・素材）から、YouTube Shorts・TikTok・Instagram Reels にそのまま投稿できる縦型のショート動画（1080×1920・30fps・H.264/AAC、約 20〜25 秒）を作る。
仕組みは `.github/workflows/video-generate.yml` と `scripts/short-video/`（サイト固有の設定は `config.ts`、エリアルアー図解カードは `cards.ts`、透過 PNG テキストは `overlay.ts`）、判断ロジックは `lib/shortVideo.ts`。

## 使い方

1. Issue を「ショート動画」テンプレートで作る（`video-slide` ラベルが付く）。「動画の狙い」だけ書けば、台本は AI が考える
2. ラベルが付くと動き出し、結果が Issue にコメントされる
   - **伸びそう** → そのまま作る
   - **伸びにくい** → 方向性（テーマ・対象のルアー・伝えたいこと）を変えずに AI が台本を直して作る。直した点はコメントに書かれる
   - **直しても伸びにくい（見込み 2/5 以下）** → 作らずに、気になる点と代案をコメントする（`video-needs-discussion` ラベル）
3. 相談の続きはコメントで。指示を書いた後、**最後の行にコマンドだけ**を書く（文中の `/video` には反応しない）

| コメント | 動き |
|---|---|
| `/video` | 本文やコメントの内容を踏まえて、もう一度判断する |
| `/video go` | 相談せずに作る（AI の調整あり） |
| `/video as-is` | 書いた台本を**一字一句変えずに**作る（本文の「この台本のまま作る」にチェックしても同じ） |

- `as-is` でも、書いていない項目（例: テロップを書かなかった）は AI が補う。AI の所見は参考としてコメントに付くが、台本には反映しない
- 作った動画の台本は、Issue 本文にそのまま貼れる形でコメントされる。貼って少し直し、`/video as-is` で作り直せる
- 動画は Actions の Artifacts からダウンロードする（30日で消える）。`GCS_VIDEO_BUCKET` を設定すると Cloud Storage にも保存する。`GDRIVE_VIDEO_FOLDER` を設定すると Google Drive（マイドライブ/<フォルダ>/）にもコピーし、Mac は Drive for desktop で Finder から、スマホは Drive アプリで見られる。ファイル名は `issue-<番号>-<日時>-<形式>.mp4` で、同じ Issue の動画が並ぶ
- Issue 本文の一番上には「📊 現状」が自動で入る（状態、台本・動画の点、最新の動画のリンク（Drive・Cloud Storage・Artifacts）と保存先、次にやること、2 回目からはこれまでの実行の履歴）。提案の Issue を作ったとき・動画を作るたびにこの部分だけ差し替わり、本文のほかの部分は変わらない。途中で失敗したときは、前回の現状の先頭に「失敗しました」の 1 行が入る。**AI にはこの部分を渡さない**（台本の読み取り・既存動画の収集の前に取り除く）
- コメントで操作できるのは、リポジトリの管理者・共同編集者だけ。AI が読むやり取りも、管理者・共同編集者とこのワークフロー自身のコメントに限る

### コメントの読み方（作成 → コメント → 作成 …）

コメントは「直前に作った動画への指示」として読む。台本を書く AI には、次の順で渡す。

| 渡すもの | 中身 |
|---|---|
| 土台の台本 | 最後に作った動画（または相談）の台本。まだ作っていなければ本文の台本 |
| 今回の指示（最優先） | 最新の結果・相談のコメントより後の、人のコメント |
| 前回の所見 | 最新の結果・相談のコメントの採点・検査の指摘、直したところ、切り口の案 |
| それより前の指示 | 前回までに反映済みのはず。土台の台本で守られているかを確かめ、抜けていれば反映させる |

- 作った後に Issue 本文の台本を手で直したら、本文の台本が土台になる（結果コメントに本文の台本の指紋 `video-body-script` を隠して残し、次の実行で比べる）
- `as-is` のときは、本文の台本をそのまま使う
- 構成（型）は、人が本文で決めたとき（と `as-is`）だけ固定する。AI が選んだ型は「泳層・ウエイト判定にして」のようなコメントで変えられる
- 失敗のお知らせ（⚠️）は「作った動画」に数えない。その前後の指示は、まとめて今回の指示になる

### AI にテーマを提案させる（video-propose.yml）

Actions タブ →「Video: Propose Short Videos」→ Run workflow。

| 入力 | 内容 |
|---|---|
| 件数 | 1〜3（既定 3） |
| テーマ（任意） | 「放流直後のスプーン選び、デッドスロー用クランク」のように「、」区切り。空なら、Google 検索と集計データから選んで提案する |

- Vertex AI の Gemini に Google 検索を使わせて調べる（出典つき）→ `siteCatalogStats()` の実測集計データも参照してテーマを選ぶ → テーマごとに動画生成と同じ構成作家・批評家で台本を書き、採点し、書き直す
- 1テーマ = 1 Issue。本文にはチェック済みの台本が埋め込まれ、そのままラベルを付ければ再採点を省略して動画化できる（コメントに指示を書いた場合や本文を手直しした場合は書き直す）
- Issue には **`video-proposal` ラベルだけ**を付ける。見て良ければ `video-slide`（または `video-veo`）ラベルを付けると、そのまま動画が作られる
- 既存の動画の Issue（開いている・閉じたもの両方）と同じテーマは避ける

### エリアトラウトルアー図鑑に特化した映像設計（フルブリード + 4種のデータ図解カード）

縦 9:16（1080×1920）の画面全体に、枠線や下部35%の色段差なしで映像をフルブリード表示し、テキスト類は Playwright で生成した透過 PNG（`overlay.ts`）を重ねる。配色はサイトのポンドブルー（`#1D4E89` / `#38BDF8`）× オレ金オレンジ（`#F76707`）で統一している。

| 要素 | 配置 |
|---|---|
| プログレスバー | 画面上端 4px（清流エメラルド） |
| サイト名・フック | 上部（y=0〜260、滑らかな暗色グラデーション上に固定表示） |
| 主役ビジュアル | 中央上段（y=245〜895）：エリアルアー図解カード / ルアー写真（ぼかし背景＋角丸ドロップシャドウ浮かせ＋ルアー名ピル） / サイト画面 |
| 要点テロップ | y=926〜1018（1行・15文字以内。図解カードビートではカード自体に見出しを持つため省略） |
| 読み上げ同期字幕 | y=1024〜1238（1〜2行・文節バランス改行 `balanceTwoLines`、行密着の角丸座布団） |
| 画面の下 35%（y >= 1248） | 投稿アプリのボタン・説明文が重なる領域のため文字を一切置かず、背景映像だけが途切れなく続く |

#### エリアルアー専用データ図解カード（`scripts/short-video/cards.ts`）

1動画あたり 2〜3 ビートを目安に、サイト画面の「証拠カット」と組み合わせて使う（同じテンプレートは1動画につき1回まで）。

| テンプレート | 種別 | 用途 |
|---|---|---|
| `card:vs-depth` | アニメーション | ポンドの水中断面で2つのルアーの浮力（F / SP / SS / S / HS）・泳層・スペックを並べて対比（ルアーが目標の泳層へ潜行・浮上するアニメ。形はスプーン・クランク・ミノー・バイブから選ぶ） |
| `card:range-fit` | 静止図解 | 釣り場の水深（cm）と魚の活性（`high` 放流直後 / `normal` / `low` スレ）に対し、ルアーの泳層が魚のいる層に合っているか・底を叩いていないかを自動判定表示（旧名 `stream-fit` も受ける） |
| `card:data-stat` | アニメーション | `siteCatalogStats()` で算出した実測本数・割合の横棒グラフ（架空スコア禁止） |
| `card:summary-table` | 静止図解 | 条件別の選び方早見表＋検索バーピル（視聴者がスクショ保存したくなるまとめ用） |

### 構成（5パターン・5〜8ビート）

YouTube Shorts・TikTok・Instagram Reels 共通で 20〜25 秒（95〜140文字・5〜8ビート、基本6ビート）に収める。中盤（ビート4付近）に必ず条件反転（「でも〇〇な川なら逆」）と無音ブレイク（`pauseBefore: 0.28`、BGM一時ミュート）を入れる。

| 型 | ラベル | 用途 |
|---|---|---|
| `compare` | 二択判定 | シンキング vs ヘビーシンキング、バルサ vs ABS、45mm vs 50mm など2択の判定 |
| `trouble` | 症状→処方 | 放流後に急に釣れなくなる・追うけど食わない・ボトムでアタリが出ない等の原因と対策 |
| `data` | データ分布 | 掲載200本超の実測集計データから意外な比率・希少スペックを軸に解説 |
| `field` | 泳層・ウエイト判定 | ポンドの水深と魚のいる泳層に対して合うウエイト・浮力・潜行深度を判定 |
| `caution` | 買う前の注意 | 定番・注目ルアーの買う前に知っておくべき注意点・向く状況／向かない状況 |

### 音声・読み上げ・BGM・SE

- **動画にする前のチェック（`checkPreGenerationGates`）**: 台本の採点のたびに、次の4つを機械的に確かめ、指摘があれば書き直す
  - 読み辞書: 読み間違えやすい漢字の語（`DIFFICULT_READING_WORDS`。泳層・釣果・放流・魚影など）が、用語集にも台本の readings にもないまま使われていないか
  - 素材: ルアーの製品画像だけを使い、ブランドのロゴやパッケージの画像を単独で使っていないか（使っていれば素材から外す）
  - 数: 別々に数えた数（モデル数と重さ・カラーの展開数など）を混ぜていないか、data-stat カードの footnote に何を数えた数かがあるか
  - 映像と話: vs-depth・range-fit カードのビートで、ナレーションがそのカードの話題（浮力・泳層・重さなど）に触れているか
- **読み上げ（SSML）**: `toSpeech()` で単位・記号・小数点（`50mm` → `50ミリ`、`1.6g` → `1点6グラム`、`0.5〜1.0m` → `0点5から1点0メートル`）と用語集（`data/video-glossary.json` + 全メーカー和名 + Issue/コメントの `読み: A=B`）を適用し、`toSsml()` で句読点に自然な間を入れて Cloud TTS に渡す
- **BGM**: プリセット4曲（`assets/bgm/`）から選択。ナレーションに合わせて自動で音量を下げるサイドチェーンダッキング（`sidechaincompress`）＋中盤の無音ブレイク時は一時ミュート＋ `-14 LUFS` 正規化（`loudnorm`）
- **SE（効果音）**: `assets/se/` に 4 種のミニマル音源（`impact` / `whoosh` / `click` / `decide`）を同梱。既定オフ（`VIDEO_ENABLE_SE=true` で有効化）

### 品質の担保（ベスト・ラウンド採用）

```
構成作家（AI）が切り口を3案考えて台本を書く
  → 批評家（別の AI）が採点基準・必須5ゲート・実測データで採点 … 80 点未満・事実の誤り・必須の修正があれば書き直す（最大 3 回）
  → 動画にする
  → Gemini が完成した動画そのものを見て採点 … 重大な問題（high）があり時間に余裕があれば作り直す（最大 1 回）
  → 複数ラウンドのうち評価の高い動画（合格 > 重大問題が少ない > 点数が高い）を採用
  → 合格: video-done / 不合格: video-draft（下書き。投稿しない）
```

### 基準に届かなかったとき

- **自分で直さずに AI に考え直させる**: `/video` とだけコメントする。前回作った台本を土台に、前回の結果コメント（採点の指摘・提案）を AI が読んで書き直してから作り直す
- **方向だけ伝える**: 「ビート2は ハイバースト を見せて」「HI BURST はハイバーストと読む」「固定で見せて」のように指示を書き、同じコメントの最後の行に `/video`（相談なしで作るなら `/video go`）
- 提案の Issue のチェック済みの台本は、コメントが `/video` だけのときに限り、書き直さずに使う。指示のコメントや前回の結果があれば、それを読んで書き直す

### 素材の指定

| 素材の書き方 | 映像 |
|---|---|
| `card:vs-depth {...}` / `card:range-fit {...}` / `card:data-stat {...}` / `card:summary-table {...}` | エリアルアー図解カード |
| `/lures/smith-d-contact/` | サイトのページをフルブリード撮影。「見せる場所」の見出しで位置合わせ。末尾に「（固定）」でパン停止 |
| `/images/lures/xxx.jpg` | サイトのルアー画像（白余白トリム＋ぼかし背景＋角丸ドロップシャドウ浮かせ＋ルアー名・スペックピル） |
| `/art/common/underwater-texture.webp` 等 | リポジトリ内の補助ビジュアル素材（`data/video-assets.json` 定義。優先度は `page` / `card` より下げ、トンマナが揃う場面だけ控えめに使用。`veo` とは原則混在させない） |
| 画像・動画を Issue にドラッグ&ドロップ | 添付した素材（動画の音は使わない） |
| `gs://<GCS_VIDEO_BUCKET>/assets/xxx.mp4` | Cloud Storage に置いた素材 |
| `veo: calm trout pond at dawn` | Veo で生成（`video-veo` のときだけ）。ライブラリに保存して使い回す |
| `背景 + 画像` | 背景の映像・背景素材（例: `/art/common/area-vertical-9x16.webp + /images/lures/xxx.jpg`）の上にルアー画像を枠なし・角丸ドロップシャドウで重ねる |

## 動かすための準備（初回のみ）

GCP は tohtok と同じプロジェクト（`tohtok-video-517303`）を使い、サービスアカウント・Workload Identity の provider・バケットはこのサイト専用のものを使う（渓流版は `keiryu-lure`。エリア版は新しく作る）。

### GCP 側のコマンド（エリア版・初回のみ）

Workload Identity のプールは渓流版と共通の `github` を使い、provider・サービスアカウント・バケットはエリア版専用に作る。GitHub の Variables（`GCP_PROJECT_ID` / `GCP_WORKLOAD_IDENTITY_PROVIDER` / `GCP_VIDEO_SERVICE_ACCOUNT` / `GCS_VIDEO_BUCKET`）は登録済み。

```bash
PROJECT_ID=tohtok-video-517303
PROJECT_NUMBER=843486217989
REPO=hagetak/areatrout-lures          # GitHub のリポジトリ名（末尾 s あり）
SA_NAME=areatrout-lure-agent
SA=$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com
POOL=github                           # 渓流版と共通のプール
PROVIDER=github-areatrout-lure
BUCKET=$PROJECT_ID-areatrout-lure-shorts

gcloud config set project $PROJECT_ID

# 1. API（有効化済みならそのまま通る）
gcloud services enable aiplatform.googleapis.com texttospeech.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com storage.googleapis.com

# 2. サービスアカウント
gcloud iam service-accounts create $SA_NAME --display-name="areatrout-lures GitHub Actions"
for ROLE in roles/aiplatform.user roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member="serviceAccount:$SA" --role=$ROLE --condition=None
done

# 3. Workload Identity provider（このリポジトリからのトークンだけ通す）
gcloud iam workload-identity-pools providers create-oidc $PROVIDER \
  --location=global --workload-identity-pool=$POOL \
  --display-name="GitHub areatrout-lures" \
  --issuer-uri="https://token.actions.githubusercontent.com" \
  --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition="assertion.repository=='$REPO'"

gcloud iam service-accounts add-iam-policy-binding $SA \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO"

# 4. 動画の保存先バケット（任意）
gcloud storage buckets create gs://$BUCKET --location=asia-northeast1 --uniform-bucket-level-access
gcloud storage buckets add-iam-policy-binding gs://$BUCKET \
  --member="serviceAccount:$SA" --role=roles/storage.objectAdmin
```

確認: Actions → `Agent: Ask AI` などを手動実行し、`google-github-actions/auth` のステップが通ること。`Permission 'iam.serviceAccounts.getAccessToken' denied` なら手順 3 の `workloadIdentityUser`（`$REPO` の綴り）を、Vertex AI の権限エラーなら手順 2 を見直す。

| Variable | 値 | 必須 |
|---|---|---|
| `GCP_PROJECT_ID` | プロジェクト ID | ✅ |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | このリポジトリ用の provider | ✅ |
| `GCP_VIDEO_SERVICE_ACCOUNT` | このサイト用のサービスアカウント | ✅ |
| `GCS_VIDEO_BUCKET` | このサイト用のバケット | 任意 |
| `VIDEO_GEMINI_MODEL` | 台本に使う Gemini のモデル（既定 `gemini-3.8-flash`） | 任意 |
| `VIDEO_VEO_MODEL` | Veo のモデル（既定 `veo-3.1-generate-001`） | 任意 |
| `VIDEO_VEO_MAX_CLIPS` | `video-veo` で新しく生成する Veo の本数の上限（既定 1） | 任意 |
| `VIDEO_CRITIC_MODEL` | 台本の採点・完成した動画の検査に使うモデル（既定は `VIDEO_GEMINI_MODEL` と同じ） | 任意 |
| `VIDEO_ENABLE_SE` | 場面転換の効果音（SE）を鳴らすなら `true`（既定オフ） | 任意 |
| `GDRIVE_VIDEO_FOLDER` | 動画をコピーする Google Drive のマイドライブ直下のフォルダ名（例 `areatrout-shorts`）。空なら Drive にはコピーしない | 任意 |

Google Drive にもコピーするときは、次の Secrets も登録する（`video-generate.yml` の「Copy video to Google Drive」ステップだけに渡し、動画づくりのスクリプトには渡さない）。

| Secret | 値 |
|---|---|
| `GDRIVE_CLIENT_ID` / `GDRIVE_CLIENT_SECRET` | GCP（`tohtok-video-517303`）の「Google Auth Platform」→「クライアント」（デスクトップ アプリ）。tohtok と同じクライアントを使い回してよい |
| `GDRIVE_RCLONE_TOKEN` | 手元の `rclone config` で作った remote `gdrive`（scope `drive.file`）のトークン。`rclone config dump \| jq -r '.gdrive.token' \| gh secret set GDRIVE_RCLONE_TOKEN`。半年使わないと失効するので、そのときは `rclone config reconnect gdrive:` して登録し直す |

- スコープは `drive.file` なので、rclone が作ったファイルしか触れない（Drive のほかのファイルは見えない）。共有の設定は変えないので、リンクを開けるのは Drive の持ち主だけ
- コピーに失敗しても全体は失敗にしない。結果のコメントに「Google Drive へのコピーに失敗」と出て、動画は Cloud Storage・Artifacts に残る

## 動作確認

- PR で `scripts/short-video/**` などを変えると、`ci-short-video-smoke.yml` が GCP を使わずに 4 種の図解カード＋ページ撮影＋フルブリード合成まで通して動画とフレーム画像を Artifacts に残す
- 手元で試す場合（ffmpeg・Chrome が必要）:

```sh
pnpm build && (cd out && python3 -m http.server 3000 &)
VIDEO_FIXTURE=true pnpm exec tsx scripts/short-video/generate.ts
```

## tohtok との違い（このプロジェクト固有の設計）

移植元: `hagetak/tohtok`（PR 87・PR 92〜96 の改善を取り込み済み）。渓流ミノー図鑑（keiryu-lure-db）経由で移植し、本リポジトリ（エリアトラウトルアー図鑑）向けに以下を特化している:

- **エリアルアー専用データ図解カード（`cards.ts`）**: `vs-depth`（水中浮力・泳層断面アニメ。スプーン・クランク・ミノー・バイブの形を描き分け）・`range-fit`（ポンドの水深・活性×泳層の適合診断図）。カラーパレットはポンドブルー×オレ金オレンジ
- **構成の型（`VIDEO_FORMATS`）**: 種別・ウエイト・泳層・活性・カラーローテーションに合わせた 5 パターン（`compare` / `trouble` / `data` / `field` / `caution`）
- **実測集計（`siteCatalogStats`）**: 掲載ルアー（種別・浮力・素材・泳層・ウエイト帯・フック仕様・タグ）をビルド時に自動集計
- **用語集・読み上げ（`data/video-glossary.json` / `toSpeech`）**: 全メーカー和名＋エリアトラウト用語（SS/MR/DR/放流/イロモノ/デッドスロー/カウントダウン/泳層/オレ金 等）＋単位（`mm`/`cm`/`m`/`g`/`%`）を自動変換
- **締めの一文オプション（`SITE.closings`）**: Issue のチェックボックスで指定された場合のみ締めの一文を固定し、未指定時は自然な二択・検索導線で締める
