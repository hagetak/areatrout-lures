---
title: "[SEO] robots.txt をビルド時生成に変更し、sitemap の lastModified を実データ基準にする"
---

## 目的
検索エンジンに正しいサイトマップ URL と、ページごとの正確な更新日時を伝える。

## 現状
- `public/robots.txt` の `Sitemap:` 行が `https://keiryu-lure.example.com/sitemap.xml`（プレースホルダー）にハードコードされている。本番 URL は `lib/utils.ts` の `SITE_URL`（環境変数 `NEXT_PUBLIC_SITE_URL`）で決まるのに、robots.txt だけ追従していない。
- `app/sitemap.ts` は全 URL の `lastModified` に `new Date()`（ビルド日時）を使っている。毎回のビルドで全ページが「更新された」扱いになり、更新シグナルとして機能していない。
- `lib/types.ts` の `Brand` と `Lure` には、バッチが書き込む `lastUpdatedAt?: string`（ISO 8601）が既にある。

## 実装手順
1. `public/robots.txt` を削除する。
2. `app/robots.ts` を新規作成する。
   - Next.js のメタデータファイル規約に従う（`node_modules/next/dist/docs/app/api-reference/file-conventions/metadata/robots.md` を読んでから実装すること）。
   - `output: 'export'` のため `export const dynamic = 'force-static'` を付ける。
   - 内容: `rules: { userAgent: '*', allow: '/' }`、`sitemap: \`${SITE_URL}/sitemap.xml\``（`SITE_URL` は `@/lib/utils` から import）。
3. `app/sitemap.ts` を修正する。
   - ルアー: `lure.lastUpdatedAt` が有効な日付文字列なら `new Date(lure.lastUpdatedAt)`、無い・不正な場合はビルド日時。
   - メーカー: 同様に `brand.lastUpdatedAt`。
   - 日付の判定は小さな関数（例: `toValidDate(value?: string): Date | undefined`）に切り出し、`lib/` に置いてテストする。
   - 固定ページ（`/`, `/brands/`, `/lures/`, `/about/`, `/privacy/`, `/contact/`）の値は現状のままでよい。
4. 3 の関数のユニットテストを `lib/sitemap.test.ts` として追加し、`package.json` の `test` スクリプトに追記する（既存の `lib/filter.test.ts` と同じく `node:test` + `node:assert/strict` を使う）。

## 制約
- 新しい依存パッケージを追加しない。
- `firebase.json` と `.github/` 配下は変更しない。
- `data/*.json` は変更しない。

## 完了条件
- `pnpm test` と `pnpm run build` が成功する。
- ビルド後の `out/robots.txt` に `Sitemap: <SITE_URL>/sitemap.xml` が出力される（環境変数未設定時はデフォルトの SITE_URL）。
- `out/sitemap.xml` のルアー/メーカー URL の `<lastmod>` が、`data/*.json` の `lastUpdatedAt` と一致する（値がある場合）。

## スコープ外
- sitemap の priority / changeFrequency の見直し
- 新しいページの追加
