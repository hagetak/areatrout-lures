---
title: "[SEO/回遊] ルアー詳細に「比較されやすい渓流ミノー」セクションを追加して内部リンクを強化する"
---

## 目的
ルアー詳細ページから、条件の近い他のルアーへの内部リンクを張る。回遊率（＝広告の表示回数）とクローラビリティを上げる。

## 現状
- ルアー詳細（`app/lures/[slug]/page.tsx` → `src/components/LurePageLayout.tsx`）から他のルアーへのリンクは、メーカーページへのリンクだけ。
- カード表示には `src/components/LureCard.tsx` がある（props: `lure: Lure`, `brandName: string`）。メーカー詳細（`BrandPageLayout.tsx`）で Grid 表示に使われている。
- データは `lib/data.ts` の `getAllLures()` / `getAllBrands()`。型は `lib/types.ts` の `Lure`（`brandId`、`buoyancy`、`targetFish`、`streamScale?`、`variations[].lengthMm`、`releaseYear?` / `releaseDate?`）。
- 日付の比較用には `lib/utils.ts` の `getReleaseSortTimestamp(lure)` がある。

## 実装手順
1. `lib/related.ts` に純粋関数 `getRelatedLures(target: Lure, all: Lure[], limit = 6): Lure[]` を実装する。
   - 自分自身（`slug` が同じもの）は除外する。
   - スコア:
     - 同じ `buoyancy` +3
     - 全長レンジ（`variations` の lengthMm の最小〜最大）が ±10mm の範囲で重なる +2
     - `targetFish` の共通数 × 1
     - `streamScale` の共通があれば +1
     - **別メーカー** +1（比較対象として他社を優先するため）
   - スコア 0 のものは含めない。同点は `getReleaseSortTimestamp` の降順、さらに同じなら `slug` の昇順（結果を決定的にする）。
2. `app/lures/[slug]/page.tsx` で関連ルアーを計算し、`LurePageLayout` に `relatedLures: { lure: Lure; brandName: string }[]` として渡す。
3. `LurePageLayout` の「定番・主要カラー」セクションの後（本文 children の**前**）に、`<Typography variant="h4" component="h2">このルアーと比較されやすい渓流ミノー</Typography>` と、`LureCard` の Grid（xs:12 / sm:6 / md:4）を表示する。0件ならセクションごと表示しない。
4. `lib/related.test.ts` を追加し、`package.json` の `test` に追記する。
   - 自分自身を含まない
   - limit を守る
   - 浮力が同じものが上位に来る
   - スコア 0 は含まない
   - 結果が決定的（2回呼んで同じ順序）

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。
- `LureCard` の見た目・props は変えない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- 現在のデータ（2件）で、`out/lures/smith-d-contact/index.html` に `/lures/duo-spearhead-ryuki/` へのリンクが含まれる。逆方向も同様。

## スコープ外
- メーカー詳細ページへの他メーカーリンク
- 関連ルアーの見た目のカスタマイズ
