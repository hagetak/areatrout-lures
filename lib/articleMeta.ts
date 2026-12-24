import type { ArticleType } from './articleBrief';

/**
 * 記事のカテゴリ定義・表示ラベル・日付整形（クライアント／サーバー両用、fs 非依存）。
 */

export const ARTICLE_TYPE_ORDER: readonly ArticleType[] = [
  'versus',
  'best-for',
  'category',
  'brand-guide',
  'monthly-new',
] as const;

export const ARTICLE_TYPE_LABELS: Record<ArticleType, string> = {
  versus: 'モデル比較',
  'best-for': '場面・目的別',
  category: '仕組み・選び方',
  'brand-guide': 'メーカーガイド',
  'monthly-new': '新着まとめ',
};

export const ARTICLE_TYPE_BADGE_STYLES: Record<ArticleType, { bg: string; color: string; border: string }> = {
  versus: { bg: '#EFF6FF', color: '#1D4ED8', border: '#BFDBFE' },
  'best-for': { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0' },
  category: { bg: '#F0F9FF', color: '#0369A1', border: '#BAE6FD' },
  'brand-guide': { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
  'monthly-new': { bg: '#F5F3FF', color: '#6D28D9', border: '#DDD6FE' },
};

/** "2026-12-10" → "2026年12月10日" */
export function formatJapaneseDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}
