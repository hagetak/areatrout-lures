---
title: "[UX] 詳細ページ本文の読みやすさを改善する（本文幅・目次・FAQ の開閉）"
---

## 目的
ルアー詳細・メーカー詳細の本文を読みやすくし、滞在時間と回遊を増やす。

## 現状
- 本文は `src/components/PageArticle.tsx` の `LureArticle` / `BrandArticle` が描画している。セクションは `Section`（h2）、FAQ は `Faqs`（Q を h3、A を段落で全部展開）。
- 外枠は `LurePageLayout.tsx` / `BrandPageLayout.tsx` の `<Container maxWidth="lg">`（最大 1200px）。PC では本文の 1 行が長すぎて読みにくい。
- 目次はない。
- `PageArticle.tsx` は Server Component（`'use client'` なし）。本文はプレーンテキストとして描画している（HTML として解釈しない）。

## 実装手順
1. **本文幅**: `LureArticle` / `BrandArticle` / `References` の外側を `<Box sx={{ maxWidth: 840, mx: 'auto' }}>` で囲む。スペック表やカード一覧など、本文以外の幅は変えない。
2. **目次**:
   - `Section` に `id` を付ける（`section-1`, `section-2` … のように表示順の連番。日本語の見出しから id を作らない）。
   - `LureArticle` / `BrandArticle` の先頭に、表示されるセクション（中身が空で出ないセクションは除く）と FAQ へのリンク一覧を「目次」として表示する。セクションが 3 つ未満なら目次は出さない。
   - Server Component のまま実装する（クリックはページ内リンク `href="#section-1"` だけで、JS は不要）。
3. **FAQ の開閉**: `Faqs` を HTML 標準の `<details>` / `<summary>` で実装する（`Box component="details"` など）。
   - 質問を `summary`、回答を中身にする。最初の 1 問だけ `open` にする。
   - MUI の `Accordion` は使わない（Client Component が増えるため）。
   - 回答の文章は閉じていても HTML に含まれること（FAQ の構造化データと内容を一致させるため）。
4. 見た目: `summary` にカーソルと余白を付け、テーマの色（`src/theme.ts`）に合わせる。

## 制約
- 新しい依存パッケージを追加しない。
- `.github/`、`firebase.json`、lockfile、`data/` は変更しない。
- 本文のテキストと見出しの文言、FAQ の JSON-LD（`lib/jsonld.ts`）は変えない。
- 本文を HTML として解釈する処理（`dangerouslySetInnerHTML` など）を入れない。

## 完了条件
- `pnpm test` / `pnpm run lint` / `pnpm run build` が成功する。
- `out/lures/smith-d-contact/index.html` に、目次のリンク（`href="#section-1"`）と、対応する `id="section-1"` がある。
- 同じファイルに `<details` と `<summary` があり、すべての FAQ の回答文が HTML に含まれている。
- `PageArticle.tsx` に `'use client'` が付いていない。

## スコープ外
- 「おすすめ」「注意点」のコールアウトなど、新しい装飾
- 本文データ（`data/content/`）の構造の変更
