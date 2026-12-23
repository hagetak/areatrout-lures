---
title: "[SEO/UX] パンくずをスラッグではなく名称で表示し、BreadcrumbList を出力する"
---

## 目的
ルアー/メーカー詳細ページのパンくずに、名称を表示する。あわせて、検索結果にパンくずが出るよう `BreadcrumbList` の構造化データを出力する。

## 現状
- `src/components/Breadcrumbs.tsx` は Client Component で、`usePathname()` から URL を分解してラベルを作っている。
- `brands` / `lures` / `about` / `privacy` / `contact` 以外のセグメントは、スラッグがそのまま表示される（例: 「ホーム > ルアー一覧 > duo-spearhead-ryuki」）。
- 使用箇所: `src/components/LurePageLayout.tsx`、`src/components/BrandPageLayout.tsx`、`app/brands/page.tsx`、`app/lures/page.tsx`、`app/about/page.tsx`、`app/privacy/page.tsx`、`app/contact/page.tsx`。
- JSON-LD は `src/components/JsonLd.tsx` の `<JsonLd data={...} />` で出力する（エスケープ済み）。
- 絶対 URL のベースは `lib/utils.ts` の `SITE_URL`。URL は末尾スラッシュ付き（`trailingSlash: true`）。

## 実装手順
1. `Breadcrumbs` を **Server Component** に書き換える（`'use client'` と `usePathname` を削除）。
   - props: `items: { label: string; href: string }[]`（先頭の「ホーム」は含めない。コンポーネント側で自動的に先頭に付ける）。
   - 最後の要素はリンクにせず、太字のテキストにする（現状の見た目を維持）。
   - 同じ項目で `BreadcrumbList` の JSON-LD を出力する: `itemListElement[i] = { '@type': 'ListItem', position: i + 1, name, item: SITE_URL + href }`。href は末尾スラッシュ付きにそろえる。
2. JSON-LD を組み立てる処理は `lib/breadcrumbs.ts` の純粋関数 `buildBreadcrumbJsonLd(items)` に切り出し、テストする。
3. 呼び出し側を修正する。
   - `LurePageLayout`: `` [{ label: 'ルアー一覧', href: '/lures/' }, { label: lure.nameJa || lure.name, href: `/lures/${lure.slug}/` }] ``
   - `BrandPageLayout`: `` [{ label: 'メーカー一覧', href: '/brands/' }, { label: brand.nameJa || brand.name, href: `/brands/${brand.slug}/` }] ``
   - 一覧・固定ページは、それぞれのページ名を1件だけ渡す（「メーカー一覧」「ルアー一覧」「このサイトについて」「プライバシーポリシー」「お問い合わせ」）。
4. `lib/breadcrumbs.test.ts` を追加し（position の連番、絶対 URL、末尾スラッシュ）、`package.json` の `test` に追記する。

## 制約
- 新しい依存パッケージを追加しない。
- 見た目（MUI Breadcrumbs のスタイル）を変えない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `out/lures/duo-spearhead-ryuki/index.html` のパンくずに「スピアヘッド リュウキ」が表示され、`duo-spearhead-ryuki` がパンくずのテキストとして現れない。
- 同 HTML に `"@type":"BreadcrumbList"` が含まれる。

## スコープ外
- パンくずのデザイン変更
