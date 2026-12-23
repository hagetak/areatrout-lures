---
title: "[SEO] ルアーが1件もないメーカーのページを noindex にし、sitemap とメーカー一覧から外す"
---

## 目的
中身の薄いページ（ルアー 0 件のメーカー詳細）が検索エンジンに登録されないようにする。薄いページが多いと、サイト全体の評価や AdSense の審査に悪影響がある。

## 現状
- Discover バッチは、未登録のメーカーを見つけるとルアーより先に `data/brands.json` へ登録する。そのため、ルアーが 1 件もないメーカーができる（現在 8 社: `kadomura-craft`, `hoozuki`, `rough-trail-handcrafted`, `otora-minnow-works`, `try-angle`, `akiya-craft`, `apeiron`, `t-craft`）。
- `app/brands/[slug]/page.tsx` は全メーカーのページを生成し、`app/sitemap.ts` も全メーカーを出力している。
- メーカー一覧（`app/brands/page.tsx`）も全メーカーを表示している。
- ルアーの取得は `lib/data.ts` の `getLuresByBrandId(brandId)`。メタデータは `lib/seo.ts` の `buildPageMetadata()`。

## 実装手順
1. `lib/data.ts` に `getBrandLureCount(brandId: string): number` と `getListedBrands(): Brand[]`（ルアーが 1 件以上あるメーカーだけを返す）を追加する。
2. `app/brands/[slug]/page.tsx`
   - ページの生成は続ける（URL を 404 にしない。あとでルアーが追加されたときに同じ URL を使うため）。
   - ルアーが 0 件のメーカーは、`generateMetadata` で `robots: { index: false, follow: true }` を返す。
   - 本文の下に「このメーカーのルアーは準備中です」と、ルアー一覧（`/lures/`）へのリンクを表示する（既存のルアー一覧セクションの代わり）。
3. `app/sitemap.ts`: メーカーは `getListedBrands()` だけを出力する。
4. `app/brands/page.tsx`: 一覧は `getListedBrands()` だけを表示する。件数表示があればそれも合わせる。
5. ヘッダー検索（`app/search-index.json/route.ts`）にメーカーが含まれている場合は、そこも `getListedBrands()` にする。
6. `lib/data.ts` の追加関数のテストを書く（既存のテストファイルの書き方に合わせる。必要なら `package.json` の `test` に追記）。

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない（0 件のメーカーを削除しない）。
- バッチスクリプト（`scripts/`）は変更しない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `out/brands/t-craft/index.html` が存在し、`<meta name="robots" content="noindex, follow">` を含む。
- `out/brands/smith/index.html` に noindex がない。
- `out/sitemap.xml` に `/brands/t-craft/` がなく、`/brands/smith/` がある。
- `out/brands/index.html` に `/brands/t-craft/` へのリンクがない。

## スコープ外
- Discover バッチがルアーのないメーカーを登録しないようにする変更（IDE で対応する）
- メーカーの削除・統合
