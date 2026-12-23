import type { Metadata } from 'next';

export interface PageMetadataInput {
  title: string;
  description: string;
  path: string; // 例: '/lures/smith-d-contact/'（先頭と末尾に '/' を付ける）
  image?: string; // サイト内パス（例: '/images/lures/x.jpg'）。省略時は共通 OGP 画像
  noindex?: boolean; // true のとき robots: noindex, follow（中身の薄いページ用）
}

export const DEFAULT_OG_IMAGE = '/opengraph-image';

/**
 * パス文字列を正規化し、先頭と末尾にスラッシュを付与する。
 * ルートパス（'/' や ''）は '/' を返す。
 */
export function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed || trimmed === '/') {
    return '/';
  }
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

/**
 * ページごとの canonical URL, Open Graph, Twitter Card メタデータを構築する。
 */
export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const normalizedPath = normalizePath(input.path);
  const image = input.image || DEFAULT_OG_IMAGE;

  return {
    title: input.title,
    description: input.description,
    alternates: {
      canonical: normalizedPath,
    },
    ...(input.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title: input.title,
      description: input.description,
      url: normalizedPath,
      type: 'website',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: input.title,
      description: input.description,
      images: [image],
    },
  };
}
