---
title: "[SEO] 構造化データ（JSON-LD）の誤りを修正する（Product の Offer / Brand / WebSite）"
---

## 目的
Google のリッチリザルトのガイドラインに反する、または誤解を招く構造化データを修正する。

## 現状
- `lib/utils.ts` の `generateLureJsonLd(lure, brand)`:
  - 在庫を確認していないのに、全 Offer が `availability: 'https://schema.org/InStock'`。
  - `priceJpy` の無いバリエーションにも Offer を出している。
  - Offer の `url` が外部サイト（公式 / Amazon / 楽天）になっている。
  - バリエーションが無い場合も、価格の無い `mainOffer` を出している。
- `lib/utils.ts` の `generateOrganizationJsonLd()` はサイト自身の Organization を返す。これが**メーカー詳細ページ**（`app/brands/[slug]/page.tsx`）で使われていて、メーカーではなく当サイトの情報になっている。
- トップページ（`app/page.tsx`）には JSON-LD が無い。
- JSON-LD の出力は `src/components/JsonLd.tsx`（エスケープ済み）を使う。`dangerouslySetInnerHTML` を直接書かないこと。

## 実装手順
1. `generateLureJsonLd` を修正する。
   - `availability` を出力しない。
   - `priceJpy` が正の数のバリエーションだけを Offer にする: `` { '@type': 'Offer', price, priceCurrency: 'JPY', url: `${SITE_URL}/lures/${lure.slug}/`, itemCondition: NewCondition } ``。`sku` は現状どおり。
   - Offer が0件なら `offers` キー自体を出力しない（`mainOffer` は削除）。
   - その他のフィールド（name / image / description / brand / releaseDate）は現状どおり。
2. `generateBrandJsonLd(brand: Brand)` を `lib/utils.ts` に追加する。
   - `{ '@context': 'https://schema.org', '@type': 'Brand', name: brand.nameJa || brand.name, alternateName: brand.name（nameJa と異なる場合のみ）, url: brand.website（あれば）, logo: brand.logo ? SITE_URL + brand.logo : undefined, description: brand.description }`。undefined のキーは出力しない。
3. `app/brands/[slug]/page.tsx` の `generateOrganizationJsonLd()` を `generateBrandJsonLd(brand)` に置き換え、TODO コメントを削除する。
4. `generateWebSiteJsonLd()` を追加し（`@type: 'WebSite'`、`name: SITE_NAME`、`url: SITE_URL + '/'`、`inLanguage: 'ja'`）、`app/page.tsx` で `JsonLd` を使って出力する。
5. `generateOrganizationJsonLd` が使われなくなったら削除する。
6. `lib/jsonld-builders.test.ts` を追加し、`package.json` の `test` に追記する。
   - 価格のあるバリエーションだけが Offer になる
   - 価格が無ければ `offers` キーが無い
   - どの Offer にも `availability` が無い
   - `generateBrandJsonLd` の `@type` が `Brand`
   - テストデータは `lib/data.ts` の `getAllLures()` / `getAllBrands()` か、テスト内で組み立てたオブジェクトを使う

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。
- FAQ の JSON-LD（`lib/jsonld.ts` の `buildFaqJsonLd`）は変更しない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `out/lures/smith-d-contact/index.html` の JSON-LD に `InStock` が含まれない（`grep -c InStock` が 0）。
- `out/brands/smith/index.html` の JSON-LD に `"@type":"Brand"` が含まれる。
- `out/index.html` に `"@type":"WebSite"` が含まれる。

## スコープ外
- `aggregateRating` / `review` の追加（実在しない評価を作らないこと）
- BreadcrumbList（別 Issue）
