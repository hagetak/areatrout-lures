---
title: "[Refactor] lib/utils.ts のラベル変換 switch 文を型安全なテーブルに置き換える"
---

## 目的
enum 値を追加したときの表示ラベルの修正漏れを、TypeScript の型チェックで検出できるようにする。**表示は一切変えない**純粋なリファクタリング。

## 現状
- `lib/utils.ts` に switch 文の変換関数が並んでいる: `mapCategoryToJapanese`, `mapBuoyancyToJapanese`, `mapBuoyancyToShortCode`, `mapBodyMaterialToJapanese`, `mapBodyMaterialToShort`, `mapTargetFishToJapanese`, `mapActionTypeToJapanese`, `mapLipTypeToJapanese`, `mapWeightSystemToJapanese`, `mapStreamScaleToJapanese`, `mapRetrieveStyleToJapanese`, `mapHookTypeToJapanese`, `mapColorTypeToJapanese`, `mapPriceRangeToJapanese`。
- どれも `default: return <引数>` で、未知の値（JSON 由来）はそのまま返す。
- `src/components/LurePageLayout.tsx` の `getColorDotHex(colorType)` も同じ形の switch 文になっている。
- 型定義は `lib/types.ts`。

## 実装手順
1. `lib/labels.ts` を新規作成し、型ごとにラベルテーブルを定義する。網羅性は型で保証すること。
   ```ts
   export const BUOYANCY_LABELS = {
     floating: 'フローティング (F)',
     sinking: 'シンキング (S)',
     'heavy-sinking': 'ヘビーシンキング (HS)',
     suspending: 'サスペンディング (SP)',
   } as const satisfies Record<BuoyancyType, string>;
   ```
   文言は現在の switch 文から**一字一句そのまま**移すこと。
2. 共通ヘルパー `labelOf<K extends string>(table: Record<K, string>, value: K): string` を作る。テーブルに無い値は `value` をそのまま返す（`Object.hasOwn` で判定し、`toString` などプロトタイプのキーにヒットしないようにする）。
3. `lib/utils.ts` の各 `mapXxx` 関数の本体を `labelOf(TABLE, value)` に置き換える。**関数名・引数・戻り値の型は変えない**（呼び出し元は修正不要にする）。
4. `getColorDotHex` も `lib/labels.ts` に `COLOR_TYPE_DOT_HEX` として移し、`LurePageLayout.tsx` からはそれを使う。未知の値は現在の default と同じ `'#94A3B8'`。
5. `lib/labels.test.ts` を追加し、以下を検証する。`package.json` の `test` スクリプトにも追記する。
   - 各テーブルの全キーについて、`mapXxx(key)` の結果がテーブルの値と一致する。
   - 未知の値（例: `'unknown' as BuoyancyType`）では、値がそのまま返る。
   - `'toString'` を渡しても `'toString'` が返る（プロトタイプ汚染の回避）。

## 制約
- 新しい依存パッケージを追加しない。
- UI の表示文言・色を変えない。
- `lib/types.ts` の型定義は変更しない。
- `.github/` 配下・`firebase.json`・`data/` は変更しない。

## 完了条件
- `pnpm test`、`pnpm run lint`、`pnpm run build` が成功する。
- `lib/utils.ts` から `mapXxx` 系の switch 文がなくなっている。

## スコープ外
- `lib/utils.ts` のその他の関数（日付処理・JSON-LD 生成）の変更
- ファイル分割以外の構造変更
