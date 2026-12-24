#!/usr/bin/env tsx
/**
 * 記事 PR へのオーナーのコメントを受けて、記事の下書きを直す。
 *
 *   COMMENT_BODY="これは3年使ってる。増水のときに頼りにしてる" pnpm exec tsx scripts/articles/revise.ts --file content/articles/<slug>.md
 *
 * 環境変数:
 *   COMMENT_BODY     コメント本文（必須）
 *   COMMENT_CONTEXT  行コメントのときの、コメントが付いた箇所（diff の抜粋。任意）
 *   DRY_RUN=true     AI を呼ばずにプロンプトだけ tmp/articles/<slug>.revise.prompt.txt に書く
 *
 * - 直すのは本文・title・description・tags だけ。draft・publishedAt・relatedLures は変えない（公開は人が決める）。
 * - 直した結果が記事として読めない、埋め込み記法が消えた、本文が極端に短くなった、のどれかなら書き出さない（終了コード 1）。
 * - tmp/articles/revise-summary.md に、返信コメント用のまとめを書く。
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema, Type } from '@google/genai';
import { ArticleBrief, ArticleType } from '../../lib/articleBrief';
import { buildFactPack } from '../../lib/articleFacts';
import { parseArticle } from '../../lib/articles';
import { textLength } from '../../lib/articleQuality';
import { getAllBrands, getAllLures } from '../../lib/data';
import { parseFrontmatter } from '../../lib/frontmatter';
import { RevisedArticle, applyRevision, buildRevisePrompt, embedLines, findStyleIssues } from '../../lib/articleWriter';
import { aiScoreLine, scoreAiLikeness } from '../../lib/articleAiScore';
import { findSecretTerms } from '../../lib/secretTerms';
import { DRY_RUN, generateJson, loadWritingGuide, usageSummary } from './gemini';

const REVISE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    body: { type: Type.STRING },
    summary: { type: Type.STRING },
  },
  required: ['title', 'description', 'tags', 'body', 'summary'],
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const file = arg('file');
  if (!file) throw new Error('--file content/articles/<slug>.md を指定してください');
  const abs = path.resolve(file);
  const articlesDir = path.resolve('content/articles');
  if (path.dirname(abs) !== articlesDir || !abs.endsWith('.md')) {
    throw new Error('直せるのは content/articles/ 直下の .md だけです');
  }
  const comment = (process.env.COMMENT_BODY ?? '').trim();
  if (!comment) throw new Error('COMMENT_BODY が空です');
  const slug = path.basename(abs, '.md');
  const original = fs.readFileSync(abs, 'utf8');
  const { data } = parseFrontmatter(original);

  const lures = getAllLures();
  const known = new Set(lures.map((l) => l.slug));
  const related = Array.isArray(data.relatedLures) ? data.relatedLures.filter((s) => known.has(s)) : [];
  const brief: ArticleBrief = {
    slug,
    type: (typeof data.type === 'string' ? data.type : 'best-for') as ArticleType,
    title: String(data.title ?? slug),
    targetQuery: '',
    intent: '',
    lureSlugs: related,
    priority: 50,
    sources: ['manual'],
  };
  const facts = related.length ? buildFactPack(brief, lures, getAllBrands()) : { allowedClaims: [] as string[] };

  const prompt = buildRevisePrompt({
    guide: loadWritingGuide(),
    article: original,
    comment,
    context: (process.env.COMMENT_CONTEXT ?? '').trim() || undefined,
    allowedClaims: facts.allowedClaims,
  });
  const tmpDir = path.resolve('tmp/articles');
  fs.mkdirSync(tmpDir, { recursive: true });
  if (DRY_RUN) {
    fs.writeFileSync(path.join(tmpDir, `${slug}.revise.prompt.txt`), prompt);
    console.log(`DRY_RUN: プロンプトを書き出しました（${prompt.length.toLocaleString()} 字）`);
    return;
  }

  const rev = await generateJson<RevisedArticle>(`修正 ${slug}`, prompt, REVISE_SCHEMA, { temperature: 0.7 });
  const revised = applyRevision(original, rev);
  if (findSecretTerms(revised).length) {
    throw new Error('書き手の名前・ブログなど、出してはいけない語が入ったため書き出しません（コメントに書いた場合も記事には入れません）');
  }

  // 安全確認: 読める・埋め込みが消えていない・極端に短くなっていない
  parseArticle(slug, revised, known);
  const before = embedLines(original);
  const after = new Set(embedLines(revised));
  const lost = before.filter((l) => !after.has(l));
  const asksToRemove = /消|削除|外して|いらない|不要/.test(comment);
  if (lost.length && !asksToRemove) {
    throw new Error(`比較表・ルアーのカードの埋め込みが消えたため、書き出しません: ${lost.join(', ')}`);
  }
  const lenBefore = textLength({ slug, raw: original });
  const lenAfter = textLength({ slug, raw: revised });
  const asksToShorten = /短く|削|減ら|コンパクト|簡潔/.test(comment);
  if (lenAfter < lenBefore * 0.6 && !asksToShorten) {
    throw new Error(`本文が ${lenBefore} 字から ${lenAfter} 字に減ったため、書き出しません（短くしたいときはコメントでそう書いてください）`);
  }

  fs.writeFileSync(abs, revised);
  const style = findStyleIssues(revised);
  // 返信コメントにも書き手の名前などを出さない
  const said = findSecretTerms(rev.summary).length ? '直しました（要約は省略しました）' : rev.summary.trim();
  const summary = [
    said,
    '',
    `本文 ${lenBefore} → ${lenAfter} 字。AI っぽさ ${scoreAiLikeness(original).score} → ${aiScoreLine(scoreAiLikeness(revised))}。${style.length ? `気になる表現: ${style.map((s) => `「${s.text}」`).join('・')}` : ''}`,
    '',
    `<sub>${usageSummary().text}</sub>`,
  ].join('\n');
  fs.writeFileSync(path.join(tmpDir, 'revise-summary.md'), summary + '\n');
  console.log(summary);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  fs.mkdirSync(path.resolve('tmp/articles'), { recursive: true });
  fs.writeFileSync(path.resolve('tmp/articles/revise-error.txt'), String(e instanceof Error ? e.message : e) + '\n');
  process.exit(1);
});
