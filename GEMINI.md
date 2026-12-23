# Gemini CLI への指示（このリポジトリ）

Gemini CLI は起動時にこのファイルを読む。Issue からの自動実装（`.github/workflows/agent-issue-to-pr.yml`）で使う。

@./AGENTS.md

## ルアー・メーカーのデータの読み方（必ず守る）

`data/lures.json`（件数が増えると数十万文字になる）と `data/brands.json` は、`read_file` や `cat` で丸ごと読まないこと。
一度読むと、以降のやり取りで毎回それを送り直すことになり、トークンの上限に当たって作業が止まる。
代わりに次のコマンドを使う。一覧には全件が、詳細には全項目が載るので、情報は欠けない。

| やりたいこと | コマンド |
|---|---|
| 全ルアーを見渡す（1 件 1 行。種類・浮力・素材・対象魚・アクション・泳層・全ウエイト/サイズ・発売年・タグ） | `pnpm -s run catalog list` |
| 全メーカーを見渡す | `pnpm -s run catalog brands` |
| 条件で探す（すべての語を含む行） | `pnpm -s run catalog search スプーン ボトム` |
| ルアー 1 件の全項目（JSON）と本文ファイルのパス | `pnpm -s run catalog show <slug または名前の一部>` |
| メーカー 1 件の全項目と、そのルアー一覧 | `pnpm -s run catalog brand <slug>` |

- ルアー・メーカーの本文は `data/content/lures/<slug>.json`・`data/content/brands/<slug>.json`。必要なものだけ読む。
- JSON を書き換えるときは、`show` で対象の現在の値を確かめてから、該当エントリだけを書き換える
  （ファイル全体を読み直して書き出さない）。
- `doc/lures.md`・`doc/brands.md` は JSON から自動生成される一覧なので、読まない・編集しない。
- 件数や割合などの数字が必要なら、自分で数えずに `node -e` で JSON を集計して確かめる。
- 画像（`public/images/` など）は読めるが、作業に必要なものだけを 1 枚ずつ開く。フォルダごとまとめて読まない（まとめて読むと上限に当たる）。
