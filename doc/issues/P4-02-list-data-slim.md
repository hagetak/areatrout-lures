---
title: "[Perf] 一覧・比較ツールに渡すルアーデータから、表示に使わない項目を削って HTML を軽くする"
---

## 目的
トップ・一覧ページの HTML を軽くして表示を速くする（Core Web Vitals と SEO の改善）。

## 現状
- `app/page.tsx` は `getAllLures()` の結果（`Lure` の全項目）をそのまま Client Component の `LureComparisonTool` に渡している。`app/lures/page.tsx` の `LureList` も同様。
- Client Component に渡した props は、全件分が HTML 内の RSC ペイロードに埋め込まれる。`data/lures.json` は現在約 550KB（146 シリーズ）で、収録数に比例して増える。
- 大きい項目:
  - `variations[]` の `amazonLink` / `rakutenLink` / `officialLink`（長い URL。一覧では使っていない可能性が高い）
  - `colors`、`referenceSources`、`actionType`、`weightSystem`、`retrieveStyle`、`lastUpdatedAt` など
- 一覧系で使っていそうな項目（実装前に必ず grep で確認すること）:
  - `LureCard.tsx`: `slug`, `name`, `nameJa`, `bodyMaterial`, `targetFish`, `releaseDate`, `releaseYear`, `officialProductUrl`, `variations`
  - `LureVisual.tsx`: `image`, `imageSourceUrl`, `lipType`, `bodyMaterial`, `name`, `nameJa`, `variations`
  - `ComparisonTable.tsx`: `id`, `brandId`, `buoyancy`, `category`, `bodyMaterial`, `name`, `nameJa`, `variations`
  - `src/hooks/useLureFilter.ts`、`lib/utils.ts` の関数（`tags`, `streamScale` など）

## 実装手順
1. `pnpm run build` を実行し、`out/index.html` と `out/lures/index.html` のサイズを記録する。
2. 一覧系コンポーネント（`LureComparisonTool` 以下、`LureList` 以下、`LureCard`、`LureVisual`、`ComparisonTable`、`useLureFilter`、それらが呼ぶ `lib/` の関数）が参照する `Lure` の項目を grep で洗い出す。
3. `lib/listData.ts` を新規作成する。
   - 型 `LureListItem`: 2 で洗い出した項目だけを持つ `Pick<Lure, ...>`。`variations` も一覧で使う項目だけに絞った型にする。
   - 関数 `toLureListItem(lure: Lure): LureListItem`: 必要な項目だけをコピーして返す（スプレッドで全項目を渡さない）。
4. `app/page.tsx` と `app/lures/page.tsx` で `getAllLures().map(toLureListItem)` を渡すようにし、一覧系コンポーネントの props の型を `LureListItem` に変える。
   - `LureCard` はルアー詳細（関連ルアー）とメーカー詳細でも使っている。そちらも `toLureListItem` を通して渡す。
5. `lib/listData.test.ts` を追加し、`package.json` の `test` に追記する。
   - 結果に `referenceSources`、`colors`、`variations[].amazonLink` が含まれない
   - 一覧で使う項目（`slug`, `name`, `variations[].lengthMm` など）は残っている
6. もう一度ビルドし、1 と比べたサイズを PR 本文に書く。

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。
- 表示内容・絞り込み・並べ替え・購入ボタンの動作を変えない。一覧で購入リンクを使っている場合は、そのリンク項目は残す。
- ルアー詳細ページ（`app/lures/[slug]/page.tsx` 本体）に渡すデータは変えない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `out/index.html` と `out/lures/index.html` が、1 より小さくなっている（目安 30% 以上）。
- `out/index.html` に `amazon.co.jp` を含む URL が出てこない（一覧で購入リンクを使っていない場合）。

## スコープ外
- ヘッダー検索のインデックス（`app/search-index.json/`）
- 比較ツールのページング・遅延読み込み
