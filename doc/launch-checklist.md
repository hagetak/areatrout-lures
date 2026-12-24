# 公開前チェックリスト（ローンチ手順・確かめ方）

サイト公開の日に抜けや漏れがないようにするためのチェックリストです。
現在の準備状況は、ターミナルで `pnpm check:launch` を実行して確認できます。

---

## 1. チェックリスト早見表

| # | 項目 | 担当 | 推奨時期 | 確かめ方 |
|---|---|---|---|---|
| 1 | **本文（data/content）の生成** | AI（バッチ）/ オーナー | 公開数日前 | `pnpm check:launch` で本文数を確認。ルアー詳細で解説・FAQ が表示されること |
| 2 | **アフィリエイト設定・リンク同期** | オーナー / AI（スクリプト） | 公開前 | `pnpm check:launch` で件数確認。ルアー詳細の Amazon / 楽天リンクが機能すること |
| 3 | **本番ドメイン決定・`NEXT_PUBLIC_SITE_URL` 設定** | オーナー | 公開前 | `pnpm check:launch` で既定値警告が出ないこと。`sitemap.xml` の URL 確認 |
| 4 | **Cloudflare Pages プロジェクト作成・DNS 設定** | オーナー | 公開当日 | `curl -I https://<ドメイン>/` で `server: cloudflare`、noindex が付いていないこと |
| 5 | **Search Console 登録・sitemap 送信** | オーナー | 公開直後 | Search Console で送信ステータス「成功しました」を確認 |
| 6 | **Google AdSense 申請** | オーナー | **本文生成・公開後** | 本文が揃ってから申請。`<head>` のタグ・`ads.txt` 配信を確認 |
| (補) | **ルアー画像・ロゴの配置** | AI（バッチ）/ オーナー | 順次 | `pnpm check:launch` で件数確認。一覧・詳細で画像が表示されること |

---

## 2. 各項目の詳細手順と確かめ方

### 1. 本文（data/content）の生成
ルアーおよびメーカーの解説本文、アクション評価、サイズ・カラー選びのガイド、FAQ などを生成します。本文がないと検索流入（SEO）や AdSense 審査で不利になります。

- **担当**: AI（Gemini / Vertex AI）＋ オーナー（実行トリガー・確認）
- **手順**:
  1. GitHub Actions → **Content: Batch Enrich Lures** を開く。
  2. まずは `batch_mode: specify`, `target_lures: <代表ルアー名>` で数件お試し実行し、生成される PR の内容・品質を確認する。
  3. 問題なければ `batch_mode: refresh_incomplete` で本文未作成のルアーを順次生成してマージする。
- **確かめ方**:
  - `pnpm check:launch` を実行し、「本文 (data/content)」の件数がカウントされていることを確認。
  - ルアー詳細ページ（`/lures/<slug>/`）を開き、キャッチコピー、特徴・アクション解説、推奨フィールド、FAQ アコーディオンが表示されていることを確認。

---

### 2. アフィリエイト設定・購入リンク同期
各ルアーの Amazon / 楽天への購入リンクを同期し、アフィリエイト ID を紐付けます。

- **担当**: オーナー（ID 取得・環境変数登録）＋ AI（同期スクリプト）
- **手順**:
  1. GitHub リポジトリの **Settings → Secrets and variables → Actions** に以下を登録（詳細は `doc/environment.md`）：
     - **Variables**: `NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG`, `NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID`
     - **Secrets**: `RAKUTEN_APP_ID`, `RAKUTEN_ACCESS_KEY`（楽天商品検索 API 用）
  2. GitHub Actions → **Maintenance: Sync Affiliates** を手動実行（またはローカルで `pnpm sync:affiliates` を実行）。
  3. 生成された PR を確認してマージする。
- **確かめ方**:
  - `pnpm check:launch` を実行し、環境変数が設定済みになり、購入リンク件数が増加していることを確認。
  - ルアー詳細ページを開き、各バリエーションの「Amazonで探す」「楽天で探す」ボタンを押し、URL に指定したアソシエイトタグやアフィリエイトリンクが含まれていることを確認。

---

### 3. 本番ドメイン決定と `NEXT_PUBLIC_SITE_URL` の設定
本番ドメインを決定し、canonical URL・sitemap.xml・OGP メタデータに反映させます。

- **担当**: オーナー
- **手順**:
  1. ドメインを取得・決定する（例: `https://areatrout.jp`）。
  2. GitHub の **Settings → Secrets and variables → Actions → Variables** で `NEXT_PUBLIC_SITE_URL` を設定（例: `https://areatrout.jp`。末尾スラッシュなし）。
  3. ローカル開発環境の `.env.local` にも必要に応じて反映する。
- **確かめ方**:
  - `pnpm check:launch` を実行し、`NEXT_PUBLIC_SITE_URL` が既定値警告でなく設定済みと表示されること。
  - `pnpm run build` を実行し、生成された `out/sitemap.xml` 内の `<loc>` や各 HTML の `<link rel="canonical" href="...">` が本番ドメインになっていることを確認。

---

### 4. Cloudflare Pages プロジェクト作成と DNS 切替
静的サイト配信基盤である Cloudflare Pages にデプロイし、カスタムドメインを接続します。

- **担当**: オーナー
- **手順**:（詳細は `doc/cloudflare-pages-migration.md`）
  1. Cloudflare にログインし、Pages プロジェクト `areatrout-lures` を Direct Upload で作成。
  2. GitHub Secrets に `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` を登録。
  3. Actions → **CI: Check & Deploy** を手動実行し、本番デプロイが成功することを確認。
  4. Pages プロジェクトの **Custom domains** から本番ドメインを追加し、DNS（CNAME / Cloudflare ネームサーバー）を設定。
  5. SSL 証明書が **Active** になるのを待つ。
  6. **注意**: Cloudflare の **Bot Fight Mode** は **OFF（デフォルト）** にしておくこと（Googlebot や AdSense クローラーの遮断を防ぐため）。
- **確かめ方**:
  - ブラウザで本番ドメインを開き、サイトが正常に表示されること。
  - ターミナルで `curl -I https://<本番ドメイン>/` を実行し、以下を確認：
    - `server: cloudflare` が返ること
    - **`x-robots-tag: noindex` が付いていないこと**（プレビュー環境 `*.pages.dev` にのみ付き、カスタムドメインには付かない仕様）

---

### 5. Google Search Console 登録と sitemap.xml 送信
Google 検索エンジンにサイトを認知させ、インデックスを促進します。

- **担当**: オーナー
- **手順**:
  1. [Google Search Console](https://search.google.com/search-console) にアクセス。
  2. **ドメインプロパティ** として登録し、指示された DNS TXT レコードをドメインの DNS に追加して所有権を確認（または HTML タグ認証）。
  3. 左メニューの **インデックス作成 → サイトマップ** を開く。
  4. `sitemap.xml` を入力して「送信」をクリック。
- **確かめ方**:
  - Search Console 管理画面で、送信したサイトマップのステータスが「成功しました」と表示されること。
  - ブラウザまたは `curl https://<本番ドメイン>/robots.txt` で、末尾に `Sitemap: https://<本番ドメイン>/sitemap.xml` が出力されていることを確認。

---

### 6. Google AdSense の申請時期と設定
Google AdSense 審査を通過し、広告を掲載できるようにします。

- **担当**: オーナー
- **申請時期の注意**:
  - **⚠️ 本文（data/content）が生成され、サイトに十分なコンテンツが揃ってから申請すること。**
  - 初期状態（本文 0 件、スペックのみの薄いページ）で申請すると、「有用性の低いコンテンツ（価値の低い広告枠）」として審査落ちする原因になります。最低でも主要メーカー・定番ルアーの本文が揃ってから申請してください。
- **手順**:
  1. [Google AdSense](https://adsense.google.com/) にサイトの URL を登録。
  2. 発行されたパブリッシャー ID（`ca-pub-xxxxxxxxxxxxxxxx`）を GitHub Variable `NEXT_PUBLIC_ADSENSE_CLIENT_ID` に登録。
  3. リポジトリの `public/ads.txt` に自アカウントの publisher 行（`google.com, pub-xxxxxxxxxxxxxxxx, DIRECT, f08c47fec0942fa0`）を追加・更新してデプロイ。
  4. Actions で再デプロイ後、AdSense 画面で審査リクエストを送信。
- **確かめ方**:
  - 本番ページの `<head>` に AdSense スクリプトタグが含まれていることを確認。
  - `curl https://<本番ドメイン>/ads.txt` で正しい pub-ID が返ることを確認。

---

### (補足) ルアー画像・ロゴの配置
ルアーの外観画像およびメーカーのロゴを配置します。

- **担当**: AI（バッチ収集）/ オーナー（手動配置）
- **現状と動作**:
  - 画像が未登録でも、システム側で自動的に SVG 図解やフォールバックが表示されるため表示崩れは起きません。
  - しかし、画像が揃っているとユーザーの回遊率やクリック率が大幅に向上します。
- **手順**:
  - `public/images/lures/<slug>.jpg` や `public/images/brands/<slug>.png` に画像を配置し、`data/lures.json` / `data/brands.json` にパスを登録。
  - またはバッチ実行時に自動取得。
- **確かめ方**:
  - `pnpm check:launch` で画像件数を確認。

---

## 3. 公開当日の最終チェックフロー

公開直前には、ローカルまたは CI 環境で以下のコマンドを順に実行してください：

```bash
# 1. 公開準備状況・環境変数の診断
pnpm check:launch

# 2. 型チェック
pnpm run typecheck

# 3. リントチェック
pnpm run lint

# 4. 単体テスト
pnpm test

# 5. SEO メタ情報・タイトルの重複チェック
pnpm check:seo

# 6. 静的ビルド確認
pnpm run build
```

すべてのコマンドがエラーなく通り、`pnpm check:launch` の重要項目（ドメイン、Cloudflare、本文など）が確認できれば公開準備完了です。
