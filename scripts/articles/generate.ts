#!/usr/bin/env tsx
/**
 * 記事ブリーフ（tmp/articles/briefs.json）から、記事の下書き content/articles/<slug>.md を作る（mousepad.tokyo から移植）。
 *
 *   pnpm exec tsx scripts/articles/generate.ts --slug <slug>        # briefs.json のうち1本
 *   pnpm exec tsx scripts/articles/generate.ts --limit 3            # 先頭から3本
 *   pnpm exec tsx scripts/articles/generate.ts --briefs path.json --slug <slug>
 *
 * - 文体は doc/writing/（persona・文体ガイド・サイト設定）、事実はファクトパック（lib/articleFacts.ts）だけ。
 * - 比較表・ルアーのカードはコード側で埋め込み記法を入れる。一次体験の目印を1か所入れる。
 * - 生成直後に parseArticle（lib/articles.ts）と品質チェック（lib/articleQuality.ts）を通す。
 *   AI っぽさの点数（lib/articleAiScore.ts）も付け、品質 error があるか ARTICLE_MIN_SCORE（既定 70）未満なら、
 *   指摘をつけて書き直させる（最大 ARTICLE_MAX_ATTEMPTS 回、既定 3）。品質 error のない中で一番点の高いものを書き出す。
 *   品質 error のない下書きが1つもなければ書き出さない（終了コード 1）。
 * - tmp/articles/<slug>.report.md に PR 本文用のまとめを書く。
 *
 * ARTICLE_WEB_SEARCH=false でウェブ検索を使わない（既定は使う。一般論・調べたことのまとめに使い、ルアーの数値はファクトパックだけ）。
 * DRY_RUN=true なら AI を呼ばず、tmp/articles/<slug>.prompt.txt にプロンプトだけ書く。
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema, Type } from '@google/genai';
import { buildFactPack } from '../../lib/articleFacts';
import { parseArticle } from '../../lib/articles';
import { QualityIssue, checkQuality, textLength } from '../../lib/articleQuality';
import { AiScore, HUMAN_SCORE_THRESHOLD, aiScoreFeedback, aiScoreLine, scoreAiLikeness } from '../../lib/articleAiScore';
import { getStructure } from '../../lib/articleTemplates';
import { getAllBrands, getAllLures } from '../../lib/data';
import { getLurePageContent } from '../../lib/content';
import { displayName } from '../../lib/articleFacts';
import { parseFrontmatter } from '../../lib/frontmatter';
import {
  ArticleDraft,
  WriterBrief,
  assembleArticle,
  buildDraftPrompt,
  findStyleIssues,
  targetLength,
} from '../../lib/articleWriter';
import { loadArticles } from './quality';
import { findSecretTerms } from '../../lib/secretTerms';
import { ARTICLE_MODEL, DRY_RUN, WEB_SEARCH, generateJson, loadWritingGuide, resolveSources, setOutput, usageSummary } from './gemini';

const MAX_ATTEMPTS = Math.min(4, Math.max(1, Number(process.env.ARTICLE_MAX_ATTEMPTS ?? 3) || 3));
const MIN_SCORE = Number(process.env.ARTICLE_MIN_SCORE ?? HUMAN_SCORE_THRESHOLD) || HUMAN_SCORE_THRESHOLD;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const DRAFT_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    description: { type: Type.STRING },
    intro: { type: Type.STRING },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { heading: { type: Type.STRING }, body: { type: Type.STRING } },
        required: ['heading', 'body'],
      },
    },
    faqs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { q: { type: Type.STRING }, a: { type: Type.STRING } },
        required: ['q', 'a'],
      },
    },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } },
    embedAfterSection: { type: Type.INTEGER },
    experienceSlot: {
      type: Type.OBJECT,
      properties: { sectionIndex: { type: Type.INTEGER }, hint: { type: Type.STRING } },
      required: ['sectionIndex', 'hint'],
    },
  },
  required: ['title', 'description', 'intro', 'sections', 'faqs', 'tags', 'embedAfterSection', 'experienceSlot'],
};

/** ルアーページの本文（AI 生成済みの解説、data/content/lures/<slug>.json）の冒頭。評判の要約として渡す */
function lureNote(slug: string): string | undefined {
  const c = getLurePageContent(slug);
  if (!c) return undefined;
  const text = [c.overviewParagraph, c.swimAndActionReview, ...c.recommendedFor, ...c.cautions].filter(Boolean).join('\n');
  return text.replace(/\n{2,}/g, '\n').trim().slice(0, 900) || undefined;
}

const todayJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

async function generateOne(brief: WriterBrief): Promise<boolean> {
  const lures = getAllLures();
  const brands = getAllBrands();
  const known = new Set(lures.map((l) => l.slug));
  const facts = buildFactPack(brief, lures, brands);
  const lureNames: Record<string, string> = {};
  const lureNotes: Record<string, string> = {};
  for (const slug of brief.lureSlugs) {
    const l = lures.find((x) => x.slug === slug);
    if (l) lureNames[slug] = displayName(l);
    const note = lureNote(slug);
    if (note) lureNotes[slug] = note;
  }
  const guide = loadWritingGuide();
  const tmpDir = path.resolve('tmp/articles');
  fs.mkdirSync(tmpDir, { recursive: true });

  let feedback: string | undefined;
  let best: { markdown: string; score: AiScore; issues: QualityIssue[]; len: number; title: string } | undefined;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const prompt = buildDraftPrompt({ guide, brief, facts, lureNotes, lureNames, feedback });
    if (DRY_RUN) {
      fs.writeFileSync(path.join(tmpDir, `${brief.slug}.prompt.txt`), prompt);
      console.log(`DRY_RUN: ${brief.slug} のプロンプトを書き出しました（${prompt.length.toLocaleString()} 字）`);
      return true;
    }

    const draft = await generateJson<ArticleDraft>(`下書き ${brief.slug}（${attempt}回目）`, prompt, DRAFT_SCHEMA, {
      maxOutputTokens: 16384,
      webSearch: WEB_SEARCH,
    });
    const markdown = assembleArticle({ brief, draft, publishedAt: todayJst(), model: ARTICLE_MODEL, dataVersion: facts.dataVersion });

    try {
      parseArticle(brief.slug, markdown, known);
    } catch (e) {
      feedback = `記事として読み込めませんでした: ${(e as Error).message}`;
      console.warn(`  ${brief.slug}: ${feedback}`);
      continue;
    }

    const others = loadArticles(path.resolve('content/articles')).filter((a) => a.slug !== brief.slug);
    const { data, body } = parseFrontmatter(markdown);
    const self = { slug: brief.slug, title: String(data.title ?? ''), draft: true, relatedLures: brief.lureSlugs, body, raw: markdown };
    const issues = checkQuality(self, others);
    if (findSecretTerms(markdown).length) {
      issues.push({ level: 'error', message: '書き手の名前・ブログなど、出してはいけない語が入っています。書き手は名乗らない' });
    }
    const errors = issues.filter((i) => i.level === 'error');
    const len = textLength(self);
    const score = scoreAiLikeness(markdown);
    console.log(`  ${brief.slug}（${attempt}回目）: ${len} 字、AI っぽさ ${aiScoreLine(score)}、品質 error ${errors.length} 件`);

    if (!errors.length && (!best || score.score > best.score.score)) {
      best = { markdown, score, issues, len, title: String(data.title ?? brief.title) };
    }
    if (!errors.length && score.score >= MIN_SCORE) break;

    const want = targetLength(brief.type);
    feedback = [
      errors.length ? errors.map((e) => `- ${e.message}`).join('\n') + `\n- 本文は ${want.min}〜${want.max} 字にする（今は ${len} 字）` : '',
      score.score < MIN_SCORE ? aiScoreFeedback(score) : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (!best) {
    console.error(`✖ ${brief.slug}: ${feedback ?? '下書きを作れませんでした'}`);
    return false;
  }

  const passed = best.score.score >= MIN_SCORE;
  const want = targetLength(brief.type);
  const style = findStyleIssues(best.markdown);
  const sources = WEB_SEARCH ? await resolveSources() : [];
  const report = [
    `### ${best.title}`,
    `- slug: \`${brief.slug}\` / 種類: ${brief.type} / 流れ: ${getStructure(brief.style?.structure).name} / 検索語: ${brief.targetQuery}`,
    `- 読者: ${brief.intent}`,
    `- ルアー: ${brief.lureSlugs.map((x) => `\`${x}\``).join(', ')}`,
    `- 本文 ${best.len} 字（目安 ${want.min}〜${want.max} 字）`,
    `- **AI っぽさ: ${aiScoreLine(best.score)}**（合格 ${MIN_SCORE} 点以上。届かないときは最大 ${MAX_ATTEMPTS} 回書き直し）`,
    `- 品質チェック: ${best.issues.length ? best.issues.map((i) => `${i.level === 'error' ? '✖' : '⚠'} ${i.message}`).join(' / ') : '問題なし'}`,
    `- 文体チェック: ${style.length ? style.map((x) => `⚠ ${x.kind === 'secret' ? '秘匿する語' : x.kind === 'forbidden' ? '書けない表現' : x.kind === 'experience' ? '体験の断定かも' : 'AIっぽい言い回し'}「${x.text}」`).join(' / ') : '問題なし'}`,
    '',
    '#### 参考にしたページ（ウェブ検索）',
    sources.length ? sources.map((x) => `- [${x.title.replace(/[[\]]/g, '')}](${x.url})`).join('\n') : '- なし',
  ].join('\n');
  fs.writeFileSync(path.join(tmpDir, `${brief.slug}.report.md`), report + '\n');
  fs.writeFileSync(path.resolve('content/articles', `${brief.slug}.md`), best.markdown);
  setOutput('title', best.title);
  setOutput('passed', String(passed));
  console.log(`${passed ? '✓' : '⚠ 基準未達のまま'} ${brief.slug}\n${report}`);
  return true;
}

async function main(): Promise<void> {
  const briefsPath = path.resolve(arg('briefs') ?? 'tmp/articles/briefs.json');
  const briefs = JSON.parse(fs.readFileSync(briefsPath, 'utf8')) as WriterBrief[];
  const slug = arg('slug');
  const limit = Math.max(1, Number(arg('limit') ?? 3) || 3);
  const targets = slug ? briefs.filter((b) => b.slug === slug) : briefs.slice(0, limit);
  if (!targets.length) throw new Error(`対象のブリーフがありません（${slug ?? `先頭 ${limit} 本`}）`);
  fs.mkdirSync(path.resolve('content/articles'), { recursive: true });
  if (fs.existsSync(path.resolve('content/articles', `${targets[0].slug}.md`)) && slug) {
    throw new Error(`content/articles/${slug}.md はすでにあります`);
  }

  let ok = 0;
  for (const b of targets) if (await generateOne(b)) ok++;
  console.log(`\n${ok} / ${targets.length} 本を書きました。${DRY_RUN ? '' : usageSummary().text}`);
  if (!DRY_RUN) fs.writeFileSync(path.resolve('tmp/articles/usage.txt'), usageSummary().text + '\n');
  if (ok < targets.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
