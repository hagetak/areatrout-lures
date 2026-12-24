import { getAllLures } from './data';
import type { Lure } from './types';
import { SITE_NAME, SITE_URL } from './utils';

/**
 * 有効な日付文字列であればミリ秒タイムスタンプを返し、
 * 未定義・空文字・無効な値であれば undefined を返す。
 */
export function parseDateToMs(value?: string | null): number | undefined {
  if (!value || typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const date = new Date(trimmed);
  const time = date.getTime();
  if (Number.isNaN(time)) {
    return undefined;
  }
  return time;
}

/**
 * lastUpdatedAt の新しい順（降順）にルアーを並べ替える。
 * 日付が無い・壊れているものは末尾に回す。
 */
export function sortLuresByLastUpdatedAt(lures: Lure[]): Lure[] {
  return [...lures].sort((a, b) => {
    const timeA = parseDateToMs(a.lastUpdatedAt);
    const timeB = parseDateToMs(b.lastUpdatedAt);

    if (timeA !== undefined && timeB !== undefined) {
      return timeB - timeA;
    }
    if (timeA !== undefined && timeB === undefined) {
      return -1;
    }
    if (timeA === undefined && timeB !== undefined) {
      return 1;
    }
    return 0;
  });
}

/**
 * lastUpdatedAt の新しい順にルアーを並べて上位 N 件を返す。
 * 日付が無い・壊れているものは後ろに回す。
 */
export function getRecentLures(limit?: number): Lure[];
export function getRecentLures(lures: Lure[], limit?: number): Lure[];
export function getRecentLures(arg1?: number | Lure[], arg2?: number): Lure[] {
  let count = 30;
  let lures: Lure[];

  if (Array.isArray(arg1)) {
    lures = arg1;
    if (typeof arg2 === 'number') {
      count = arg2;
    }
  } else {
    lures = getAllLures();
    if (typeof arg1 === 'number') {
      count = arg1;
    }
  }

  return sortLuresByLastUpdatedAt(lures).slice(0, count);
}

/**
 * XML の特殊文字を実体参照にエスケープする。
 */
export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface BuildRssFeedOptions {
  siteUrl?: string;
  title?: string;
  description?: string;
}

/**
 * ルアー一覧から RSS 2.0 の XML 文字列を生成する。
 */
export function buildLureRssFeed(
  lures: Lure[],
  brandMap?: Map<string, string> | Record<string, string>,
  options?: BuildRssFeedOptions
): string {
  const baseUrl = (options?.siteUrl ?? SITE_URL).replace(/\/+$/, '');
  const feedTitle = options?.title ?? `${SITE_NAME} 新着・更新ルアー`;
  const feedDescription =
    options?.description ?? `${SITE_NAME}に登録・更新されたエリアトラウトルアーの一覧です。`;
  const feedUrl = `${baseUrl}/feed.xml`;
  const siteHomeUrl = `${baseUrl}/`;

  const getBrandName = (brandId: string): string => {
    if (!brandMap) return brandId;
    if (brandMap instanceof Map) {
      return brandMap.get(brandId) || brandId;
    }
    return brandMap[brandId] || brandId;
  };

  const itemsXml = lures
    .map((lure) => {
      const lureName = lure.nameJa || lure.name;
      const brandName = getBrandName(lure.brandId);
      const itemUrl = `${baseUrl}/lures/${lure.slug}/`;
      const itemTitle = `${brandName} ${lureName}`;
      const itemDescription = `${brandName}「${lureName}」の詳細情報。最終更新: ${lure.lastUpdatedAt ?? '不明'}`;

      const ms = parseDateToMs(lure.lastUpdatedAt);
      const pubDateXml = ms !== undefined ? `      <pubDate>${new Date(ms).toUTCString()}</pubDate>\n` : '';

      return `    <item>
      <title>${escapeXml(itemTitle)}</title>
      <link>${escapeXml(itemUrl)}</link>
      <guid isPermaLink="true">${escapeXml(itemUrl)}</guid>
${pubDateXml}      <description>${escapeXml(itemDescription)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(feedTitle)}</title>
    <link>${escapeXml(siteHomeUrl)}</link>
    <description>${escapeXml(feedDescription)}</description>
    <language>ja</language>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
${itemsXml ? `${itemsXml}\n` : ''}  </channel>
</rss>
`;
}
