#!/usr/bin/env tsx
/**
 * 記事の下書きを公開状態（draft: false）に切り替える。
 * PR コメントの `/publish` コマンド、またはローカルからの一括公開に使う。
 *
 *   pnpm exec tsx scripts/articles/publish.ts --file content/articles/<slug>.md
 *
 * - frontmatter の draft を false にし、reviewedAt を当日（JST）に設定する（元が下書きなら publishedAt も更新）。
 * - 本文に残っている `<!-- 一次体験 ... -->` 目印コメントを取り除く。
 * - parseArticle と checkQuality を通し、エラーがあれば書き出さない（終了コード 1）。
 * - tmp/articles/publish-summary.md に、返信コメント用のまとめを書く。
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArticle } from '../../lib/articles';
import { checkQuality } from '../../lib/articleQuality';
import { publishArticle } from '../../lib/articleWriter';
import { getAllLures } from '../../lib/data';
import { parseFrontmatter } from '../../lib/frontmatter';
import { loadArticles } from './quality';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const todayJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

function main(): void {
  const file = arg('file');
  if (!file) throw new Error('--file content/articles/<slug>.md を指定してください');
  const abs = path.resolve(file);
  const articlesDir = path.resolve('content/articles');
  if (path.dirname(abs) !== articlesDir || !abs.endsWith('.md')) {
    throw new Error('公開できるのは content/articles/ 直下の .md だけです');
  }
  if (!fs.existsSync(abs)) {
    throw new Error(`記事ファイルが見つかりません: ${file}`);
  }

  const slug = path.basename(abs, '.md');
  const original = fs.readFileSync(abs, 'utf8');
  const date = arg('date') ?? todayJst();
  const result = publishArticle(original, { date });

  const known = new Set(getAllLures().map((l) => l.slug));
  parseArticle(slug, result.markdown, known);

  const others = loadArticles(articlesDir).filter((a) => a.slug !== slug);
  const { data, body } = parseFrontmatter(result.markdown);
  const relatedLures = Array.isArray(data.relatedLures) ? data.relatedLures : [];
  const issues = checkQuality(
    { slug, title: String(data.title ?? slug), draft: false, relatedLures, body, raw: result.markdown },
    others
  );
  const errors = issues.filter((i) => i.level === 'error');
  if (errors.length > 0) {
    throw new Error(`品質チェックでエラーが出たため公開しません:\n${errors.map((e) => `- ${e.message}`).join('\n')}`);
  }

  const tmpDir = path.resolve('tmp/articles');
  fs.mkdirSync(tmpDir, { recursive: true });

  if (result.changed) {
    fs.writeFileSync(abs, result.markdown);
  }

  const warnings = issues.filter((i) => i.level === 'warn');
  const lines = [
    `- \`draft: false\` に変更しました（\`reviewedAt: ${date}\`${result.wasDraft ? ` / \`publishedAt: ${date}\`` : ''}）`,
    ...(result.removedExperienceMarkers > 0
      ? [`- \`<!-- 一次体験 ... -->\` の目印コメントを ${result.removedExperienceMarkers} 件削除しました`]
      : []),
    ...(warnings.length > 0
      ? ['', '⚠ 警告（公開は可能）:', ...warnings.map((w) => `- ${w.message}`)]
      : []),
  ];
  const summary = lines.join('\n');
  fs.writeFileSync(path.join(tmpDir, 'publish-summary.md'), summary + '\n');
  console.log(summary);
}

try {
  main();
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  console.error(msg);
  fs.mkdirSync(path.resolve('tmp/articles'), { recursive: true });
  fs.writeFileSync(path.resolve('tmp/articles/publish-error.txt'), msg + '\n');
  process.exit(1);
}
