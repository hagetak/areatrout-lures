import type { Brand, FaqItem, Lure } from './types';
import { SITE_URL } from './utils';

/**
 * JSON-LD を script 要素に埋め込める文字列にする。
 * データ中の `</script>` や HTML 特殊文字で script 要素を抜けられないようエスケープする。
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildFaqJsonLd(faqs: FaqItem[]): Record<string, unknown> | null {
  if (faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

export interface ItemListElementInput {
  name: string;
  url: string;
  description?: string;
  image?: string;
}

export interface ItemListJsonLdOptions {
  name: string;
  itemListElement: readonly ItemListElementInput[];
  description?: string;
  url?: string;
}

/**
 * Schema.org の ItemList 構造化データを生成する。
 */
export function buildItemListJsonLd(options: ItemListJsonLdOptions): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: options.name,
    ...(options.description ? { description: options.description } : {}),
    ...(options.url ? { url: options.url } : {}),
    numberOfItems: options.itemListElement.length,
    itemListElement: options.itemListElement.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      url: item.url,
      ...(item.description ? { description: item.description } : {}),
      ...(item.image ? { image: item.image } : {}),
    })),
  };
}

const toLureListElement = (lure: Lure): ItemListElementInput => ({
  name: lure.nameJa || lure.name,
  url: `${SITE_URL}/lures/${lure.slug}/`,
  image: lure.image ? `${SITE_URL}${lure.image}` : undefined,
});

/**
 * 全ルアー一覧（/lures/）向けの ItemList 構造化データを生成する。
 */
export function generateLureListJsonLd(lures: readonly Lure[]): Record<string, unknown> {
  return buildItemListJsonLd({
    name: 'エリアトラウトルアー一覧',
    description: `登録されているエリアトラウト（管理釣り場）用ルアーの全モデル一覧（全${lures.length}シリーズ）。`,
    url: `${SITE_URL}/lures/`,
    itemListElement: lures.map(toLureListElement),
  });
}

/**
 * メーカー一覧（/brands/）向けの ItemList 構造化データを生成する。
 */
export function generateBrandListJsonLd(brands: readonly Brand[]): Record<string, unknown> {
  return buildItemListJsonLd({
    name: 'エリアトラウトルアーメーカー一覧',
    description: `エリアトラウト用ルアーを展開する主要メーカー一覧（全${brands.length}社）。`,
    url: `${SITE_URL}/brands/`,
    itemListElement: brands.map((brand) => ({
      name: brand.nameJa || brand.name,
      url: `${SITE_URL}/brands/${brand.slug}/`,
      description: brand.description,
    })),
  });
}

/**
 * メーカー詳細（/brands/[slug]/）のルアー一覧向け ItemList 構造化データを生成する。
 */
export function generateBrandLuresItemListJsonLd(
  brand: Brand,
  lures: readonly Lure[]
): Record<string, unknown> {
  const brandName = brand.nameJa || brand.name;
  return buildItemListJsonLd({
    name: `${brandName}のエリアトラウトルアー一覧`,
    description: `${brandName}が展開するエリアトラウト用ルアー一覧（全${lures.length}モデル）。`,
    url: `${SITE_URL}/brands/${brand.slug}/`,
    itemListElement: lures.map(toLureListElement),
  });
}

/**
 * ルアー詳細（/lures/[slug]/）の関連ルアー向け ItemList 構造化データを生成する。
 */
export function generateRelatedLuresItemListJsonLd(
  targetLure: Lure,
  related: readonly Lure[]
): Record<string, unknown> | null {
  if (related.length === 0) return null;
  const targetName = targetLure.nameJa || targetLure.name;
  return buildItemListJsonLd({
    name: `${targetName}と比較されやすいエリアトラウトルアー`,
    description: `${targetName}と種類・自重・浮力が近く、比較検討されるエリアトラウト用ルアー`,
    url: `${SITE_URL}/lures/${targetLure.slug}/`,
    itemListElement: related.map(toLureListElement),
  });
}
