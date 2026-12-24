import fs from 'fs';
import path from 'path';
import { Brand, Lure, SearchItem } from './types';
import { getBrandAliases, getLureAliases, toLooseSearchKey } from './searchAliases';
import {
  formatReleaseDate,
  getEffectiveLureTags,
  getLureReleaseYear,
  mapBodyMaterialToJapanese,
  mapBuoyancyToJapanese,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
  mapTargetFishToJapanese,
} from './utils';

const dataDirectory = path.join(process.cwd(), 'data');

let brandsCache: Brand[] | null = null;
let luresCache: Lure[] | null = null;
let searchItemsCache: SearchItem[] | null = null;

/**
 * Reads and parses data/brands.json.
 */
export function getAllBrands(): Brand[] {
  if (brandsCache) {
    return brandsCache;
  }
  const filePath = path.join(dataDirectory, 'brands.json');
  try {
    const fileContents = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(fileContents);
    const brands: Brand[] = data.brands;
    if (!brands) {
      throw new Error('brands.json does not contain a "brands" array.');
    }
    brandsCache = brands;
    return brands;
  } catch (error) {
    console.error('Error reading or parsing brands.json:', error);
    throw new Error(`Failed to load brands data: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function getBrandBySlug(slug: string): Brand | undefined {
  return getAllBrands().find((brand) => brand.slug === slug);
}

/**
 * Reads and parses data/lures.json.
 */
export function getAllLures(): Lure[] {
  if (luresCache) {
    return luresCache;
  }
  const filePath = path.join(dataDirectory, 'lures.json');
  try {
    const fileContents = fs.readFileSync(filePath, 'utf8');
    const data = JSON.parse(fileContents);
    const lures: Lure[] = data.lures;
    if (!lures) {
      throw new Error('lures.json does not contain a "lures" array.');
    }
    luresCache = lures;
    return lures;
  } catch (error) {
    console.error('Error reading or parsing lures.json:', error);
    throw new Error(`Failed to load lures data: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function getLureBySlug(slug: string): Lure | undefined {
  return getAllLures().find((lure) => lure.slug === slug);
}

export function getLuresByBrandId(brandId: string): Lure[] {
  return getAllLures().filter((lure) => lure.brandId === brandId);
}

export function getBrandLureCount(brandId: string): number {
  return getLuresByBrandId(brandId).length;
}

/**
 * ルアーが1件以上あるメーカーだけを返す。
 * 0件のメーカー（Discover が先に登録したもの）はページだけ残して noindex にし、
 * 一覧・sitemap・検索からは外す。
 */
export function getListedBrands(): Brand[] {
  const brandIds = new Set(getAllLures().map((lure) => lure.brandId));
  return getAllBrands().filter((brand) => brandIds.has(brand.id));
}

/**
 * Returns a lightweight list of search items (brands and lures)
 * suitable for client-side autocomplete and fast searching.
 */
export function getSearchItems(): SearchItem[] {
  if (searchItemsCache) {
    return searchItemsCache;
  }

  const brands = getListedBrands();
  const lures = getAllLures();
  const brandMap = new Map<string, Brand>();
  for (const brand of brands) {
    brandMap.set(brand.id, brand);
  }

  const items: SearchItem[] = [];

  for (const b of brands) {
    const brandAliases = getBrandAliases(b.id);
    const looseKeys = [
      toLooseSearchKey(b.name),
      b.nameJa ? toLooseSearchKey(b.nameJa) : '',
      ...brandAliases.map(toLooseSearchKey),
    ].filter(Boolean);

    const rawKeywords = [
      b.name,
      b.nameJa,
      b.slug,
      b.id,
      ...(b.tags || []),
      ...brandAliases,
      ...looseKeys,
    ].filter(Boolean) as string[];
    const keywords = Array.from(new Set(rawKeywords));

    items.push({
      id: `brand-${b.id}`,
      type: 'brand',
      title: b.name,
      titleJa: b.nameJa,
      subtitle: b.country ? `メーカー (${b.country})` : 'メーカー',
      slug: b.slug,
      url: `/brands/${b.slug}/`,
      image: b.logo,
      keywords,
    });
  }

  for (const l of lures) {
    const brand = brandMap.get(l.brandId);
    const brandName = brand ? brand.name : '';
    const brandNameJa = brand ? brand.nameJa : '';

    const variationNames = l.variations.map((v) => v.name);
    const targetFishNames = l.targetFish.map(mapTargetFishToJapanese);
    const colorNames = (l.colors || []).map((c) => c.name);
    const effectiveTags = getEffectiveLureTags(l);
    const releaseYear = getLureReleaseYear(l);
    const formattedRelease = formatReleaseDate(l.releaseDate, l.releaseYear);

    const lureAliases = getLureAliases(l.slug);
    const looseKeys = [
      toLooseSearchKey(l.name),
      l.nameJa ? toLooseSearchKey(l.nameJa) : '',
      ...lureAliases.map(toLooseSearchKey),
    ].filter(Boolean);

    const rawKeywords = [
      l.name,
      l.nameJa,
      l.slug,
      brandName,
      brandNameJa,
      l.category,
      mapCategoryToJapanese(l.category),
      l.buoyancy,
      mapBuoyancyToShortCode(l.buoyancy),
      mapBuoyancyToJapanese(l.buoyancy),
      l.bodyMaterial,
      mapBodyMaterialToJapanese(l.bodyMaterial),
      l.releaseDate,
      releaseYear ? String(releaseYear) : undefined,
      releaseYear ? `${releaseYear}年` : undefined,
      formattedRelease || undefined,
      ...targetFishNames,
      ...variationNames,
      ...colorNames,
      ...effectiveTags,
      ...lureAliases,
      ...looseKeys,
    ].filter(Boolean) as string[];
    const keywords = Array.from(new Set(rawKeywords));

    const subtitleParts = [
      brandName || undefined,
      mapBuoyancyToShortCode(l.buoyancy),
      releaseYear ? `${releaseYear}年` : undefined,
    ].filter(Boolean);

    items.push({
      id: `lure-${l.id}`,
      type: 'lure',
      title: l.name,
      titleJa: l.nameJa,
      subtitle: subtitleParts.length > 0 ? subtitleParts.join(' / ') : 'エリアトラウトルアー',
      slug: l.slug,
      url: `/lures/${l.slug}/`,
      image: l.image || (brand ? brand.logo : undefined),
      keywords,
    });
  }

  searchItemsCache = items;
  return items;
}
