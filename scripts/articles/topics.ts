#!/usr/bin/env tsx
/**
 * テーマ（任意）から、記事案を N 本作って tmp/articles/briefs.json に書き出す。
 *
 *   pnpm exec tsx scripts/articles/topics.ts --count 10 --theme "放流直後"
 *   pnpm exec tsx scripts/articles/topics.ts --count 3            # テーマなし（DB から選ぶ）
 *
 * 環境変数:
 *   EXCLUDE_SLUGS  作成中の PR がある記事の slug（カンマ区切り。ワークフローが articles/* ブランチから渡す）
 *   DRY_RUN=true   AI を呼ばず、プロンプトだけ tmp/articles/topics.prompt.txt に書く
 *   ARTICLE_GEMINI_MODEL / GCP_PROJECT_ID / GEMINI_LOCATION（gemini.ts 参照）
 *
 * GitHub Actions では $GITHUB_OUTPUT に slugs・briefs（JSON 配列）を書く。各ブリーフが1本の PR になる。
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema, Type } from '@google/genai';
import { getAllBrands, getAllLures } from '../../lib/data';
import { brandLine, lureLine } from '../../lib/catalog';
import { parseFrontmatter } from '../../lib/frontmatter';
import {
  ExistingArticleRef,
  MAX_ARTICLES_PER_RUN,
  SITE_PROFILE,
  TopicIdea,
  WRITABLE_TYPES,
  buildTopicPrompt,
  normalizeTopics,
} from '../../lib/articleWriter';
import { STRUCTURES } from '../../lib/articleTemplates';
import { DRY_RUN, generateJson, setOutput, usageSummary } from './gemini';


function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function loadExistingArticles(): ExistingArticleRef[] {
  const dir = path.resolve('content/articles');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const { data } = parseFrontmatter(fs.readFileSync(path.join(dir, f), 'utf8'));
      return {
        slug: f.slice(0, -3),
        title: typeof data.title === 'string' ? data.title : f,
        relatedLures: Array.isArray(data.relatedLures) ? data.relatedLures : [],
      };
    });
}

const TOPIC_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    topics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          slug: { type: Type.STRING },
          type: { type: Type.STRING, enum: [...WRITABLE_TYPES] },
          title: { type: Type.STRING },
          targetQuery: { type: Type.STRING },
          intent: { type: Type.STRING },
          angle: { type: Type.STRING },
          lureSlugs: { type: Type.ARRAY, items: { type: Type.STRING } },
          brandSlug: { type: Type.STRING },
          structure: { type: Type.STRING, enum: STRUCTURES.map((s) => s.id) },
        },
        required: ['slug', 'type', 'title', 'targetQuery', 'intent', 'angle', 'lureSlugs'],
      },
    },
  },
  required: ['topics'],
};

async function main(): Promise<void> {
  const count = Math.min(MAX_ARTICLES_PER_RUN, Math.max(1, Number(arg('count') ?? process.env.ARTICLE_COUNT ?? 3) || 3));
  const theme = (arg('theme') ?? process.env.ARTICLE_THEME ?? '').trim();
  const out = path.resolve(arg('out') ?? 'tmp/articles/briefs.json');
  const excludeSlugs = (process.env.EXCLUDE_SLUGS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const lures = getAllLures();
  const brands = getAllBrands();
  const brandById = new Map(brands.map((b) => [b.id, b]));
  const existing = loadExistingArticles();
  const known = { lures: new Set(lures.map((l) => l.slug)), brands: new Set(brands.map((b) => b.slug)) };

  // 少し多めに出させて、検証で落ちた分を埋める
  const ask = Math.min(MAX_ARTICLES_PER_RUN + 4, count + Math.max(2, Math.ceil(count / 3)));
  const prompt = buildTopicPrompt({
    count: ask,
    theme,
    catalogLines: lures.map((l) => lureLine(l, brandById.get(l.brandId))),
    brandLines: brands
      .map((b) => ({ b, n: lures.filter((l) => l.brandId === b.id).length }))
      .filter(({ n }) => n > 0)
      .map(({ b, n }) => brandLine(b, n)),
    existing,
    excludeSlugs,
    ideaHints: theme ? undefined : [...SITE_PROFILE.ideaHints],
  });

  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (DRY_RUN) {
    fs.writeFileSync(path.join(path.dirname(out), 'topics.prompt.txt'), prompt);
    fs.writeFileSync(out, '[]\n');
    setOutput('slugs', '[]');
    setOutput('briefs', '[]');
    console.log(`DRY_RUN: プロンプトを書き出しました（${prompt.length.toLocaleString()} 字）。AI は呼んでいません。`);
    return;
  }

  const res = await generateJson<{ topics: TopicIdea[] }>('記事案', prompt, TOPIC_SCHEMA, { temperature: 1.0 });
  const { briefs, rejected } = normalizeTopics(res.topics ?? [], known, existing, {
    excludeSlugs,
    theme,
    limit: count,
    seed: Number(process.env.GITHUB_RUN_NUMBER ?? 0) || 0, // 実行ごとに書き出し・締めの組み合わせをずらす
  });

  fs.writeFileSync(out, JSON.stringify(briefs, null, 2) + '\n');
  setOutput('slugs', JSON.stringify(briefs.map((b) => b.slug)));
  setOutput('briefs', JSON.stringify(briefs));
  setOutput('count', String(briefs.length));

  console.log(`記事案 ${briefs.length} 本（依頼 ${count} 本、テーマ: ${theme || 'なし'}）`);
  for (const b of briefs) console.log(`- [${b.type} / 流れ: ${b.style?.structure}] ${b.slug}: ${b.title}（${b.lureSlugs.join(', ')}）`);
  if (rejected.length) {
    console.log(`使わなかった案 ${rejected.length} 本:`);
    for (const r of rejected) console.log(`- ${r.slug}: ${r.reasons.join(' / ')}`);
  }
  if (briefs.length < count) console.log(`::warning::記事案が ${count} 本に届きませんでした（${briefs.length} 本）`);
  console.log(usageSummary().text);
  if (!briefs.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
