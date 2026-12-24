import fs from 'fs';
import path from 'path';
import { Block, FaqEntry, extractEmbedSlugs, extractFaqs, inlineToText, parseMarkdown } from './markdown';
import { parseFrontmatter } from './frontmatter';
import { findSecretTerms } from './secretTerms';
import { getAllLures } from './data';
import type { ArticleType } from './articleBrief';
import { ARTICLE_TYPE_LABELS, ARTICLE_TYPE_ORDER } from './articleMeta';

export { ARTICLE_TYPE_LABELS, ARTICLE_TYPE_ORDER };

/**
 * 記事（content/articles/<slug>.md）の読み込み。
 * draft: true の記事は `npm run dev` でだけ表示され、本番ビルドには含まれない。
 */

const VALID_ARTICLE_TYPES = new Set<string>(ARTICLE_TYPE_ORDER);

export interface Article {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
  reviewedAt?: string;
  type?: ArticleType;
  tags: string[];
  /** 記事で紹介したルアーの slug。記事の末尾にカードを出し、ルアー詳細から記事へリンクする */
  relatedLures: string[];
  featured: boolean;
  draft: boolean;
  blocks: Block[];
  faqs: FaqEntry[];
  /** 本文文字数からの読了目安（分） */
  readingMinutes: number;
}

const articlesDirectory = path.join(process.cwd(), 'content', 'articles');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const includeDrafts = () => process.env.NODE_ENV !== 'production';

function estimateReadingMinutes(blocks: Block[]): number {
  let chars = 0;
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'paragraph') {
      chars += inlineToText(b.children).length;
    } else if (b.type === 'list') {
      for (const item of b.items) chars += inlineToText(item).length;
    }
  }
  return Math.max(1, Math.round(chars / 600));
}

export function parseArticle(slug: string, source: string, knownLureSlugs: Set<string>): Article {
  const { data, body } = parseFrontmatter(source);
  const where = `content/articles/${slug}.md`;
  if (findSecretTerms(source).length) {
    throw new Error(`${where}: 書き手の名前・ブログなど、記事に出してはいけない語が入っています（書き手のペルソナの「秘匿」の行）`);
  }
  const str = (key: string, required: boolean) => {
    const v = data[key];
    if (v === undefined || v === '') {
      if (required) throw new Error(`${where}: "${key}" is required`);
      return undefined;
    }
    if (typeof v !== 'string') throw new Error(`${where}: "${key}" must be a string`);
    return v;
  };
  const list = (key: string) => {
    const v = data[key];
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new Error(`${where}: "${key}" must be a list like [a, b]`);
    return v;
  };

  if (!SLUG.test(slug)) throw new Error(`${where}: file name must be lower-case kebab-case`);
  const publishedAt = str('publishedAt', true)!;
  const updatedAt = str('updatedAt', false);
  const reviewedAt = str('reviewedAt', false);
  for (const [k, v] of [['publishedAt', publishedAt], ['updatedAt', updatedAt], ['reviewedAt', reviewedAt]] as const) {
    if (v && !DATE.test(v)) throw new Error(`${where}: "${k}" must be YYYY-MM-DD`);
  }
  const relatedLures = list('relatedLures');
  const unknown = relatedLures.filter((s) => !knownLureSlugs.has(s));
  if (unknown.length) throw new Error(`${where}: unknown relatedLures: ${unknown.join(', ')}`);

  const blocks = parseMarkdown(body);
  const embeddedSlugs = extractEmbedSlugs(blocks);
  const unknownEmbedded = embeddedSlugs.filter((s) => !knownLureSlugs.has(s));
  if (unknownEmbedded.length) {
    throw new Error(`${where}: unknown embedded lure slug(s): ${unknownEmbedded.join(', ')}`);
  }
  const rawType = str('type', false);
  const type = rawType && VALID_ARTICLE_TYPES.has(rawType) ? (rawType as ArticleType) : undefined;

  return {
    slug,
    title: str('title', true)!,
    description: str('description', true)!,
    publishedAt,
    updatedAt,
    reviewedAt,
    ...(type ? { type } : {}),
    tags: list('tags'),
    relatedLures,
    featured: data.featured === true,
    draft: data.draft === true,
    blocks,
    faqs: extractFaqs(blocks),
    readingMinutes: estimateReadingMinutes(blocks),
  };
}

let cache: Article[] | null = null;

/** 公開順（新しい順）。本番ビルドでは下書きを除く */
export function getAllArticles(): Article[] {
  if (!cache) {
    const known = new Set(getAllLures().map((l) => l.slug));
    const files = fs.existsSync(articlesDirectory)
      ? fs.readdirSync(articlesDirectory).filter((f) => f.endsWith('.md'))
      : [];
    cache = files
      .map((f) => parseArticle(f.slice(0, -3), fs.readFileSync(path.join(articlesDirectory, f), 'utf8'), known))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug));
  }
  return includeDrafts() ? cache : cache.filter((a) => !a.draft);
}

export function getArticleBySlug(slug: string): Article | undefined {
  return getAllArticles().find((a) => a.slug === slug);
}

export function getFeaturedArticles(): Article[] {
  return getAllArticles().filter((a) => a.featured);
}

/** そのルアーを紹介している記事（ルアー詳細から記事へのリンク用） */
export function getArticlesForLure(lureSlug: string): Article[] {
  return getAllArticles().filter((a) => a.relatedLures.includes(lureSlug) || extractEmbedSlugs(a.blocks).includes(lureSlug));
}
