import type { LureVariation } from './types';

export const AMAZON_ASSOCIATE_TAG =
  process.env.NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG ||
  process.env.AMAZON_ASSOCIATE_TAG ||
  '';

export const RAKUTEN_AFFILIATE_ID =
  process.env.NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID ||
  process.env.RAKUTEN_AFFILIATE_ID ||
  '';

/**
 * 一般の外部リンク（target="_blank"）で使う rel 属性。
 * リバースタブナビング（window.opener 経由の書き換え）とリファラーの漏れを防ぐ。
 */
export const EXTERNAL_LINK_REL = 'noopener noreferrer';

/**
 * アフィリエイトリンク（Amazon・楽天市場）で使う rel 属性。
 * EXTERNAL_LINK_REL に加え、検索エンジンの商用リンクの指定に合わせて sponsored を付ける。
 */
export const AFFILIATE_LINK_REL = 'noopener noreferrer sponsored';

/**
 * メーカー名とルアー名の重複を避けて検索クエリを組み立てる
 * 例: ("SMITH", "D-Contact", "50S") -> "SMITH D-Contact 50S"
 */
export function buildLureSearchQuery(
  brandName: string,
  lureName: string,
  variationName?: string
): string {
  const cleanBrand = brandName.trim();
  const cleanLure = lureName.trim();

  const normalizedBrand = cleanBrand.toLowerCase().replace(/\s+/g, '');
  const normalizedLure = cleanLure.toLowerCase().replace(/\s+/g, '');

  const base =
    cleanBrand && normalizedLure.startsWith(normalizedBrand)
      ? cleanLure
      : [cleanBrand, cleanLure].filter(Boolean).join(' ');

  const cleanVariation = (variationName || '').trim();
  if (!cleanVariation || /^(standard|default)$/i.test(cleanVariation)) {
    return base;
  }

  return `${base} ${cleanVariation}`.trim();
}

/**
 * Amazon URL にアソシエイトタグ (tag=...) を安全に付与する
 */
export function withAmazonTag(rawUrl: string, tag: string = AMAZON_ASSOCIATE_TAG): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'amazon.co.jp' || host.endsWith('.amazon.co.jp')) {
      if (tag) {
        parsed.searchParams.set('tag', tag);
      }
      return parsed.toString();
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

/**
 * ASIN → 既存amazonLink(+tag) → 検索URL(+tag) の優先順位でAmazonリンクを解決
 */
export function resolveAmazonUrl(
  variation: LureVariation | undefined,
  brandName: string,
  lureName: string,
  tag: string = AMAZON_ASSOCIATE_TAG
): string {
  const asin = variation?.asin?.trim();
  if (asin && /^[A-Z0-9]{10}$/i.test(asin)) {
    const params = tag ? `?tag=${encodeURIComponent(tag)}` : '';
    return `https://www.amazon.co.jp/dp/${asin.toUpperCase()}${params}`;
  }

  if (variation?.amazonLink?.trim()) {
    return withAmazonTag(variation.amazonLink, tag);
  }

  const query = buildLureSearchQuery(brandName, lureName, variation?.name);
  const url = new URL('https://www.amazon.co.jp/s');
  url.searchParams.set('k', query);
  if (tag) {
    url.searchParams.set('tag', tag);
  }
  return url.toString();
}

/**
 * 既存rakutenLink（API取得済みaffiliateUrl含む）→ 楽天検索URL の優先順位で楽天リンクを解決
 */
export function resolveRakutenUrl(
  variation: LureVariation | undefined,
  brandName: string,
  lureName: string
): string {
  if (variation?.rakutenLink?.trim()) {
    return variation.rakutenLink.trim();
  }

  const query = buildLureSearchQuery(brandName, lureName, variation?.name);
  return `https://search.rakuten.co.jp/search/mall/${encodeURIComponent(query)}/`;
}
