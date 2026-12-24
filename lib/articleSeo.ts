import type { Metadata } from 'next';
import { buildPageMetadata } from './seo';
import { SITE_NAME, SITE_URL } from './utils';

/** 記事ページの title・description・OGP（記事一覧・記事詳細で使う） */
export function articleMetadata(article: {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
  tags: string[];
}): Metadata {
  const base = buildPageMetadata({
    path: `/articles/${article.slug}/`,
    title: `${article.title} | ${SITE_NAME}`,
    description: article.description,
  });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: 'article',
      publishedTime: article.publishedAt,
      ...(article.updatedAt ? { modifiedTime: article.updatedAt } : {}),
      tags: article.tags,
    },
  };
}

export function generateArticleJsonLd(article: {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt || article.publishedAt,
    mainEntityOfPage: `${SITE_URL}/articles/${article.slug}/`,
    author: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
    publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
  };
}

/** "2026-12-10" → "2026年12月10日" */
export function formatJapaneseDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}
