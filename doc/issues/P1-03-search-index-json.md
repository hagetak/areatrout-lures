---
title: "[Perf/SEO] ヘッダー検索のインデックスを全ページ埋め込みから静的JSONの遅延読み込みに変更する"
---

## 目的
全ページに埋め込まれている検索インデックスを外し、HTML / RSC ペイロードを軽くする（Core Web Vitals の改善）。ルアー数が増えても各ページの重さが増えないようにする。

## 現状
- `app/layout.tsx` で `getSearchItems()`（`lib/data.ts`）を呼び、結果を `<Header searchItems={searchItems} />` に渡している。
- `src/components/Header.tsx` は Client Component で、`searchItems` を `SearchBar`（`src/components/SearchBar.tsx`）の `items` prop に、3か所で渡している（モバイル検索・デスクトップ・メニュー内）。
- その結果、**検索インデックス全体が全ページの RSC ペイロードにシリアライズされる**。
- `SearchBar` は `items` と入力文字列から `searchItems(items, query, 5)`（`lib/search.ts`）で候補を出している。

## 実装手順
1. `app/search-index.json/route.ts` を新規作成する。
   - 静的エクスポートの Route Handler 規約に従う（`node_modules/next/dist/docs/app/guides/static-exports.md` の「Route Handlers」を読むこと）。
   - `export const dynamic = 'force-static'`
   - `export async function GET() { return Response.json(getSearchItems()); }`
2. `src/hooks/useSearchIndex.ts`（Client 用フック）を新規作成する。
   - 戻り値: `{ items: SearchItem[]; status: 'idle' | 'loading' | 'ready' | 'error'; load: () => void }`
   - `load()` は初回だけ `fetch('/search-index.json')` を実行する。結果はモジュールスコープの Promise にキャッシュし、複数の `SearchBar` インスタンスやページ遷移の間で再取得しない。
   - レスポンスは `Array.isArray` で検証し、不正なら `status: 'error'`、`items: []`。
3. `SearchBar` を修正する。
   - `items` prop を削除し、内部で `useSearchIndex()` を使う。
   - 入力欄の `onFocus` で `load()` を呼ぶ。
   - 候補計算は従来どおり `searchItems(items, debouncedQuery, 5)`。
   - 読み込み中は MUI Autocomplete の `loading` / `loadingText="読み込み中…"` を使う。エラー時は候補なし。
4. `Header` から `searchItems` prop と、`SearchBar` への受け渡しを削除する。
5. `app/layout.tsx` から `getSearchItems()` の呼び出し、try/catch、関連 import を削除する。
6. `lib/search.ts` と `lib/search.test.ts` は変更しない。

## 制約
- 新しい依存パッケージ（SWR など）を追加しない。
- 検索結果の内容・順位・UI の見た目を変えない。
- `.github/` 配下・`firebase.json`・`data/` は変更しない。

## 完了条件
- `pnpm test`、`pnpm run lint`、`pnpm run build` が成功する。
- `out/search-index.json` が生成され、中身が SearchItem の配列である。
- `out/index.html` と `out/lures/index.html` に、SearchItem 固有のフィールド（例: `"keywords":[`）が含まれない（`grep -c '"keywords":\[' out/index.html` が 0）。

## スコープ外
- 検索アルゴリズム（`lib/search.ts`）の変更
- トップページの比較ツール（`LureComparisonTool`）に渡しているデータの変更
