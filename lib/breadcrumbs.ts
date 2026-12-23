import { SITE_URL } from './utils';

export interface BreadcrumbItem {
  label: string;
  href: string;
}

export interface BreadcrumbListItemJsonLd {
  '@type': 'ListItem';
  position: number;
  name: string;
  item: string;
}

export interface BreadcrumbListJsonLd {
  '@context': 'https://schema.org';
  '@type': 'BreadcrumbList';
  itemListElement: BreadcrumbListItemJsonLd[];
}

export const HOME_BREADCRUMB_ITEM: BreadcrumbItem = {
  label: 'ホーム',
  href: '/',
};

/**
 * 相対パスまたは絶対URLを受け取り、SITE_URL を起点とする末尾スラッシュ付きの絶対URLに正規化する。
 */
export function toAbsoluteBreadcrumbUrl(href: string): string {
  const trimmed = href.trim();
  const base = SITE_URL.replace(/\/+$/, '');

  if (!trimmed || trimmed === '/') {
    return `${base}/`;
  }

  // 既に完全な URL (http:// or https://) の場合
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
  }

  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const withTrailing = withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
  return `${base}${withTrailing}`;
}

/**
 * パンくず項目リストから Schema.org の BreadcrumbList 構造化データを生成する。
 * items に先頭の「ホーム」が含まれていない場合は自動で付与する。
 */
export function buildBreadcrumbJsonLd(items: readonly BreadcrumbItem[]): BreadcrumbListJsonLd {
  const base = SITE_URL.replace(/\/+$/, '');
  const homeAbsoluteUrl = `${base}/`;

  const hasHome =
    items.length > 0 &&
    (items[0].href === '/' ||
      items[0].href === '' ||
      toAbsoluteBreadcrumbUrl(items[0].href) === homeAbsoluteUrl);

  const fullItems: BreadcrumbItem[] = hasHome ? [...items] : [HOME_BREADCRUMB_ITEM, ...items];

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: fullItems.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      item: toAbsoluteBreadcrumbUrl(item.href),
    })),
  };
}
