---
title: "[SEO] canonical / OGP / Twitter Card メタデータを全ページに整備する"
---

## 目的
全ページに canonical URL と、ページごとの OGP / Twitter Card を出力する。重複 URL（`keiryu-lure-db.web.app` と `keiryu-lure.com`、末尾スラッシュの有無）による評価の分散を防ぎ、SNS で共有したときの表示を整える。

## 現状
- canonical が一切出力されていない。Firebase の既定 URL `https://keiryu-lure-db.web.app` でも同じ内容が配信されている。
- `app/layout.tsx` の `metadata` は `metadataBase` / `title` / `description` のみで、`openGraph` / `twitter` が無い。
- OGP 画像は `app/opengraph-image.tsx`（サイト共通）のみ。
- `metadata` / `generateMetadata` を持つページ:
  - `app/page.tsx`（無し。layout の値を使う）
  - `app/lures/page.tsx`、`app/brands/page.tsx`、`app/about/page.tsx`、`app/privacy/page.tsx`、`app/contact/page.tsx`（`export const metadata`）
  - `app/lures/[slug]/page.tsx`、`app/brands/[slug]/page.tsx`（`generateMetadata`。`params` は `Promise<{ slug: string }>`）
- 正規 URL のベースは `lib/utils.ts` の `SITE_URL`。`next.config.js` は `trailingSlash: true`。

## 実装手順
1. 実装前に `node_modules/next/dist/docs/app/api-reference/functions/generate-metadata.md` を読み、`alternates.canonical`・`openGraph`・`twitter` の仕様を確認する。
2. `lib/seo.ts` を新規作成し、次の関数を実装する。
   ```ts
   export function buildPageMetadata(input: {
     title: string;
     description: string;
     path: string;      // 例: '/lures/smith-d-contact/'（先頭と末尾に '/' を付ける）
     image?: string;    // サイト内パス（例: '/images/lures/x.jpg'）。省略時は共通 OGP 画像
   }): Metadata
   ```
   - `alternates.canonical`: `path` が `/` で始まり `/` で終わるよう正規化してから設定する（`metadataBase` があるので相対パスでよい）。
   - `openGraph`: `title` / `description` / `url`（= canonical と同じ）/ `type: 'website'`。`image` があれば `images: [image]`。
   - `twitter`: `card: 'summary_large_image'` / `title` / `description`。
3. `app/layout.tsx` の `metadata` に、サイト共通の `openGraph: { siteName: SITE_NAME, locale: 'ja_JP', type: 'website' }` と `twitter: { card: 'summary_large_image' }` を追加する。
4. 上に挙げた全ページの `metadata` / `generateMetadata` を `buildPageMetadata` 経由に置き換える。**title と description の文言は変えない**。トップページは `app/page.tsx` に `metadata`（path `/`）を新たに追加する。
5. ルアー詳細は `lure.image` があれば OGP 画像に使う。
6. `lib/seo.test.ts` を追加し（`node:test` + `node:assert/strict`）、`package.json` の `test` スクリプトに追記する。
   - path の正規化（`'lures/x'` → `'/lures/x/'`、`'/'` → `'/'`）
   - canonical と `og:url` が一致すること
   - `image` の有無で `openGraph.images` が変わること

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。
- ルアー/メーカーの個別 `page.tsx` は作らない（`[slug]` の1ファイルずつ）。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `grep -o '<link rel="canonical"[^>]*>' out/lures/smith-d-contact/index.html` が `https://keiryu-lure.com/lures/smith-d-contact/` を指す（環境変数未設定時の既定値）。
- `out/index.html`、`out/brands/smith/index.html`、`out/about/index.html` にも canonical と `og:url` が出力される。

## スコープ外
- title / description の文言変更
- ページ別の OGP 画像の新規生成（`opengraph-image.tsx` の追加）
