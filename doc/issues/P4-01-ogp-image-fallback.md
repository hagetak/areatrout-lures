---
title: "[SEO] 画像のないページで OGP / Twitter 画像が消える問題を直し、一覧ページの title に件数を入れる"
---

## 目的
SNS で共有されたときに、どのページでもサムネイル画像が出るようにする。あわせて一覧ページの title に収録件数を入れ、検索結果での訴求力を上げる。

## 現状
- `lib/seo.ts` の `buildPageMetadata()` は、`image` が渡されたときだけ `openGraph.images` を設定する。
- Next.js の仕様では、ページ側で `openGraph` オブジェクトを指定すると、`app/opengraph-image.tsx`（サイト共通の OGP 画像）が**継承されなくなる**。`twitter` も同様。
- そのため、`image` を渡していないページ（トップ、一覧、メーカー詳細、画像のないルアー詳細、about / privacy / contact）では、`og:image` と `twitter:image` が出力されていない可能性が高い。
- 一覧ページの title は `渓流ルアー・ミノー一覧 | 渓流ミノー図鑑`（`app/lures/page.tsx`）、`渓流ルアーメーカー一覧 | 渓流ミノー図鑑`（`app/brands/page.tsx`）で、件数が入っていない。

## 実装手順
1. まず `node_modules/next/dist/docs/` で `opengraph-image` と `generateMetadata` の説明（metadata の継承・上書きの仕様）を読む。
2. `pnpm run build` 後に `out/brands/smith/index.html` と `out/index.html` を確認し、`og:image` が出ていないことを確かめる（出ている場合は、この Issue の 3 は不要。その旨を PR に書く）。
3. `lib/seo.ts` の `buildPageMetadata()` を修正する。
   - `image` がないときは、サイト共通の OGP 画像（`/opengraph-image` として出力される画像。`out/` 内の実際のパスを確認して使う）を `openGraph.images` と `twitter.images` に設定する。
   - `image` があるときは、その画像を `openGraph.images` と `twitter.images` の両方に設定する（今は twitter 側に画像がない）。
4. 一覧ページの title に件数を入れる。
   - `app/lures/page.tsx`: `渓流ルアー・ミノー一覧（{件数}シリーズ） | 渓流ミノー図鑑`
   - `app/brands/page.tsx`: `渓流ルアーメーカー一覧（{件数}社） | 渓流ミノー図鑑`
   - 件数は `getAllLures().length` / `getAllBrands().length` から求める（`export const metadata` を `generateMetadata` に変えてよい）。
5. `lib/seo.test.ts` にテストを追加する。
   - `image` なし → `openGraph.images` と `twitter.images` に共通画像が入る
   - `image` あり → 両方にその画像が入る

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。
- 各ページの title / description の文言は、4 以外は変えない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `out/index.html`、`out/brands/smith/index.html`、`out/lures/index.html` に `og:image` と `twitter:image` の meta タグがある。
- `out/lures/index.html` の `<title>` に件数が入っている。

## スコープ外
- ページごとの OGP 画像の自動生成
- `title.template` の導入
