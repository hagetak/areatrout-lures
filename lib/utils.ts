import {
  ActionType,
  BodyMaterial,
  Brand,
  BuoyancyType,
  HookType,
  LipType,
  Lure,
  LureCategory,
  LureColorType,
  LureVariation,
  NEW_RELEASE_TAG,
  PriceRange,
  RetrieveStyle,
  SwimRange,
  TargetFish,
  WeightSystem,
} from './types';
import {
  ACTION_TYPE_LABELS,
  BODY_MATERIAL_LABELS,
  BODY_MATERIAL_SHORT_LABELS,
  BUOYANCY_LABELS,
  BUOYANCY_SHORT_CODES,
  CATEGORY_LABELS,
  COLOR_TYPE_LABELS,
  HOOK_TYPE_LABELS,
  LIP_TYPE_LABELS,
  PRICE_RANGE_LABELS,
  RETRIEVE_STYLE_LABELS,
  SWIM_RANGE_LABELS,
  TARGET_FISH_LABELS,
  WEIGHT_SYSTEM_LABELS,
  labelOf,
} from './labels';

export { getColorDotHex } from './labels';

export const SITE_NAME = 'エリアトラウトルアー図鑑';
export const SITE_TAGLINE = 'スプーン・クランク・ミノー・バイブを横断比較できる、管理釣り場ルアー図鑑';
/** 正規 URL。Variable に `areatrout.jp` のようにスキーム無しで入っていても https:// を補い、末尾の / は落とす */
export const normalizeSiteUrl = (raw: string | undefined): string => {
  const value = (raw || '').trim().replace(/\/+$/, '');
  if (!value) return 'https://areatrout.jp';
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
};
export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

export const getVariationBuoyancy = (lure: Lure, variation?: LureVariation): BuoyancyType => {
  return variation?.buoyancy || lure.buoyancy;
};

export const getLureAllBuoyancies = (lure: Lure): BuoyancyType[] => {
  const set = new Set<BuoyancyType>([lure.buoyancy]);
  for (const v of lure.variations) {
    if (v.buoyancy) set.add(v.buoyancy);
  }
  return Array.from(set);
};

/**
 * 数値の配列から schema.org の QuantitativeValue を作る。1種類なら value、幅があれば minValue / maxValue。
 */
const buildQuantitativeValue = (
  values: number[],
  unitCode: string,
  unitText: string
): Record<string, unknown> | null => {
  const finite = values.filter((n) => Number.isFinite(n) && n > 0);
  if (finite.length === 0) return null;
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  return {
    '@type': 'QuantitativeValue',
    ...(min === max ? { value: min } : { minValue: min, maxValue: max }),
    unitCode,
    unitText,
  };
};

export const generateLureJsonLd = (
  lure: Lure,
  brand: Brand,
  relatedLures?: readonly Lure[]
): Record<string, unknown> | null => {
  const variationPrices = (lure.variations || [])
    .map((v) => v.priceJpy)
    .filter((p): p is number => typeof p === 'number' && p > 0);
  const prices =
    variationPrices.length > 0
      ? variationPrices
      : typeof lure.referencePriceJpy === 'number' && lure.referencePriceJpy > 0
        ? [lure.referencePriceJpy]
        : [];

  // Google の商品スニペットは Product に offers / review / aggregateRating のいずれかを必須とする。
  // 価格情報が無く、実在しないレビュー・評価も作れないルアーは Product JSON-LD を出力しない。
  if (prices.length === 0) return null;

  const parsedRelease = parseReleaseDate(lure.releaseDate, lure.releaseYear);
  const isoReleaseDate =
    parsedRelease?.precision === 'day' && lure.releaseDate ? lure.releaseDate : undefined;

  // 当サイトは直販ECではなくスペック比較カタログ（Amazon・楽天等への外部リンク）のため、
  // 直販向けの Offer（発送・返品・在庫を要求する販売者リスティング対象）ではなく AggregateOffer を出力する。
  const offers = {
    '@type': 'AggregateOffer',
    lowPrice: Math.min(...prices),
    highPrice: Math.max(...prices),
    priceCurrency: 'JPY',
    offerCount: prices.length,
    url: `${SITE_URL}/lures/${lure.slug}/`,
  };

  // エリア用ルアーは自重(g)が主スペック。全長はスプーン等で非公表のことがあるため、あるときだけ出す
  const variations = lure.variations || [];
  const weight = buildQuantitativeValue(
    variations.map((v) => v.weightG),
    'GRM',
    'g'
  );
  const length = buildQuantitativeValue(
    variations.map((v) => v.lengthMm).filter((n): n is number => typeof n === 'number'),
    'MMT',
    'mm'
  );

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: lure.nameJa || lure.name,
    url: `${SITE_URL}/lures/${lure.slug}/`,
    image: lure.image ? `${SITE_URL}${lure.image}` : `${SITE_URL}/images/placeholder.png`,
    description: `${brand.nameJa || brand.name}のエリアトラウト用${mapCategoryToJapanese(lure.category)}「${lure.nameJa || lure.name}」。${formatWeightRange(lure.variations)}・${mapBuoyancyToJapanese(lure.buoyancy)}・${mapBodyMaterialToJapanese(lure.bodyMaterial)}製。${lure.targetFish.map(mapTargetFishToJapanese).join('・')}狙いに対応。`,
    sku: lure.slug,
    category: `エリアトラウト用${mapCategoryToJapanese(lure.category)}`,
    material: mapBodyMaterialToJapanese(lure.bodyMaterial),
    ...(weight ? { weight } : {}),
    ...(length ? { additionalProperty: [{ ...length, '@type': 'PropertyValue', name: '全長' }] } : {}),
    ...(isoReleaseDate ? { releaseDate: isoReleaseDate } : {}),
    brand: {
      '@type': 'Brand',
      name: brand.nameJa || brand.name,
      url: `${SITE_URL}/brands/${brand.slug}/`,
    },
    offers,
    ...(relatedLures && relatedLures.length > 0
      ? {
          isRelatedTo: relatedLures.map((r) => ({
            '@type': 'Product',
            name: r.nameJa || r.name,
            url: `${SITE_URL}/lures/${r.slug}/`,
          })),
        }
      : {}),
  };
};

export const generateBrandJsonLd = (brand: Brand): Record<string, unknown> => {
  const name = brand.nameJa || brand.name;
  const hasAlternate = Boolean(brand.nameJa && brand.nameJa !== brand.name);
  const logo = brand.logo
    ? brand.logo.startsWith('http')
      ? brand.logo
      : `${SITE_URL}${brand.logo.startsWith('/') ? '' : '/'}${brand.logo}`
    : undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Brand',
    name,
    ...(hasAlternate ? { alternateName: brand.name } : {}),
    ...(brand.website ? { url: brand.website } : {}),
    ...(logo ? { logo } : {}),
    ...(brand.description ? { description: brand.description } : {}),
  };
};

export const generateWebSiteJsonLd = (): Record<string, unknown> => {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    inLanguage: 'ja',
  };
};

export const mapCategoryToJapanese = (category: LureCategory): string => {
  return labelOf(CATEGORY_LABELS, category);
};

export const mapBuoyancyToJapanese = (buoyancy: BuoyancyType): string => {
  return labelOf(BUOYANCY_LABELS, buoyancy);
};

export const mapBuoyancyToShortCode = (buoyancy: BuoyancyType): string => {
  return labelOf(BUOYANCY_SHORT_CODES, buoyancy);
};

export const mapBodyMaterialToJapanese = (material: BodyMaterial): string => {
  return labelOf(BODY_MATERIAL_LABELS, material);
};

export const mapBodyMaterialToShort = (material: BodyMaterial): string => {
  return labelOf(BODY_MATERIAL_SHORT_LABELS, material);
};

export const mapTargetFishToJapanese = (fish: TargetFish): string => {
  return labelOf(TARGET_FISH_LABELS, fish);
};

export const mapActionTypeToJapanese = (action: ActionType): string => {
  return labelOf(ACTION_TYPE_LABELS, action);
};

export const mapLipTypeToJapanese = (lip: LipType): string => {
  return labelOf(LIP_TYPE_LABELS, lip);
};

export const mapWeightSystemToJapanese = (weight: WeightSystem): string => {
  return labelOf(WEIGHT_SYSTEM_LABELS, weight);
};

export const mapSwimRangeToJapanese = (scale: SwimRange): string => {
  return labelOf(SWIM_RANGE_LABELS, scale);
};

export const mapRetrieveStyleToJapanese = (style: RetrieveStyle): string => {
  return labelOf(RETRIEVE_STYLE_LABELS, style);
};

export const mapHookTypeToJapanese = (hook: HookType): string => {
  return labelOf(HOOK_TYPE_LABELS, hook);
};

/** 標準フック仕様の表示（例: "シングルフック（バーブレス）"） */
export const formatHookSpec = (lure: Pick<Lure, 'hookType' | 'barbless'>): string | null => {
  if (!lure.hookType) return null;
  const label = mapHookTypeToJapanese(lure.hookType);
  return lure.barbless ? `${label}（バーブレス）` : label;
};

export const mapColorTypeToJapanese = (colorType: LureColorType): string => {
  return labelOf(COLOR_TYPE_LABELS, colorType);
};

export const mapPriceRangeToJapanese = (priceRange: PriceRange): string => {
  return labelOf(PRICE_RANGE_LABELS, priceRange);
};

export const formatLengthRange = (variations: LureVariation[]): string => {
  if (!variations || variations.length === 0) return '-';
  const lengths = variations
    .map((v) => v.lengthMm)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  if (lengths.length === 0) return '-';
  const min = Math.min(...lengths);
  const max = Math.max(...lengths);
  return min === max ? `${min}mm` : `${min}〜${max}mm`;
};

export const formatWeightRange = (variations: LureVariation[]): string => {
  if (!variations || variations.length === 0) return '-';
  const weights = variations.map((v) => v.weightG).filter((n) => Number.isFinite(n));
  if (weights.length === 0) return '-';
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  return min === max ? `${min}g` : `${min}〜${max}g`;
};

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export interface ParsedReleaseDate {
  year: number;
  month?: number; // 1-12
  day?: number; // 1-31
  precision: 'day' | 'month' | 'year';
}

function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Returns YYYY-MM-DD in Japan Standard Time (UTC+9).
 */
export const getJstDateKey = (date: Date = new Date()): string => {
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Parses a JST calendar date key (YYYY-MM-DD) into a Date representing noon JST.
 */
export const parseJstDateKey = (dateKey: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return new Date();
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // 12:00 JST === 03:00 UTC
  return new Date(Date.UTC(year, month - 1, day, 3, 0, 0));
};

/**
 * Normalizes flexible release date strings (e.g. "2026-3-5", "2026/03", "2026年3月15日", "2026")
 * into canonical `releaseDate` ("YYYY-MM-DD" or "YYYY-MM") and `releaseYear` (YYYY).
 */
export const normalizeReleaseDate = (
  raw?: string
): { releaseDate?: string; releaseYear?: number } => {
  if (!raw || typeof raw !== 'string') return {};
  const trimmed = raw.trim();
  if (!trimmed) return {};

  const fullMatch = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/.exec(trimmed);
  if (fullMatch) {
    const year = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    const day = Number(fullMatch[3]);
    if (year >= 1950 && year <= 2100 && month >= 1 && month <= 12) {
      const maxDay = getDaysInMonth(year, month);
      if (day >= 1 && day <= maxDay) {
        return {
          releaseDate: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
          releaseYear: year,
        };
      }
    }
    return {};
  }

  const ymMatch = /^(\d{4})[-/.年](\d{1,2})月?$/.exec(trimmed);
  if (ymMatch) {
    const year = Number(ymMatch[1]);
    const month = Number(ymMatch[2]);
    if (year >= 1950 && year <= 2100 && month >= 1 && month <= 12) {
      return {
        releaseDate: `${year}-${String(month).padStart(2, '0')}`,
        releaseYear: year,
      };
    }
    return {};
  }

  const yearMatch = /^(\d{4})年?$/.exec(trimmed);
  if (yearMatch) {
    const year = Number(yearMatch[1]);
    if (year >= 1950 && year <= 2100) {
      return { releaseYear: year };
    }
  }

  return {};
};

/**
 * Parses releaseDate ("YYYY-MM-DD" or "YYYY-MM") with fallback to releaseYear.
 */
export const parseReleaseDate = (
  releaseDate?: string,
  releaseYear?: number
): ParsedReleaseDate | null => {
  if (releaseDate) {
    const normalized = normalizeReleaseDate(releaseDate);
    if (normalized.releaseDate) {
      const parts = normalized.releaseDate.split('-').map(Number);
      if (parts.length === 3) {
        return { year: parts[0], month: parts[1], day: parts[2], precision: 'day' };
      }
      if (parts.length === 2) {
        return { year: parts[0], month: parts[1], precision: 'month' };
      }
    }
    if (normalized.releaseYear) {
      return { year: normalized.releaseYear, precision: 'year' };
    }
  }

  if (
    typeof releaseYear === 'number' &&
    Number.isInteger(releaseYear) &&
    releaseYear >= 1950 &&
    releaseYear <= 2100
  ) {
    return { year: releaseYear, precision: 'year' };
  }

  return null;
};

/**
 * Formats releaseDate / releaseYear into natural Japanese ("2026年3月15日", "2026年3月", "2004年").
 */
export const formatReleaseDate = (releaseDate?: string, releaseYear?: number): string | null => {
  const parsed = parseReleaseDate(releaseDate, releaseYear);
  if (!parsed) return null;
  if (parsed.precision === 'day' && parsed.month && parsed.day) {
    return `${parsed.year}年${parsed.month}月${parsed.day}日`;
  }
  if (parsed.precision === 'month' && parsed.month) {
    return `${parsed.year}年${parsed.month}月`;
  }
  return `${parsed.year}年`;
};

/**
 * Returns true if the lure was released within 1 year of `referenceDate` (JST calendar date).
 * - Day precision ("YYYY-MM-DD"): released on or after the same calendar date 1 year ago.
 * - Month precision ("YYYY-MM"): released on or after the same year-month 1 year ago.
 * - Year precision (releaseYear only): Jan 1 of releaseYear is on or after 1 year ago.
 */
export const isNewReleaseLure = (
  lure: Pick<Lure, 'releaseDate' | 'releaseYear'>,
  referenceDate: Date = new Date()
): boolean => {
  const parsed = parseReleaseDate(lure.releaseDate, lure.releaseYear);
  if (!parsed) return false;

  const jstNow = new Date(referenceDate.getTime() + JST_OFFSET_MS);
  const nowYear = jstNow.getUTCFullYear();
  const nowMonth = jstNow.getUTCMonth() + 1;
  const nowDay = jstNow.getUTCDate();

  const cutoffYear = nowYear - 1;
  const cutoffMonth = nowMonth;
  const cutoffDay = Math.min(nowDay, getDaysInMonth(cutoffYear, cutoffMonth));

  if (parsed.precision === 'day' && parsed.month && parsed.day) {
    const releaseUtc = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
    const cutoffUtc = Date.UTC(cutoffYear, cutoffMonth - 1, cutoffDay);
    return releaseUtc >= cutoffUtc;
  }

  if (parsed.precision === 'month' && parsed.month) {
    const releaseYm = parsed.year * 12 + parsed.month;
    const cutoffYm = cutoffYear * 12 + cutoffMonth;
    return releaseYm >= cutoffYm;
  }

  // Year-only fallback: conservative Jan 1 comparison
  const releaseUtc = Date.UTC(parsed.year, 0, 1);
  const cutoffUtc = Date.UTC(cutoffYear, cutoffMonth - 1, cutoffDay);
  return releaseUtc >= cutoffUtc;
};

/**
 * Returns the lure's effective tags, dynamically prepending '新作' when released within 1 year
 * and stripping any stale static '新作' from older lures.
 */
export const getEffectiveLureTags = (
  lure: Pick<Lure, 'tags' | 'releaseDate' | 'releaseYear'>,
  referenceDate: Date = new Date()
): string[] => {
  const staticTags = (lure.tags || []).filter((tag) => tag !== NEW_RELEASE_TAG);
  if (isNewReleaseLure(lure, referenceDate)) {
    return [NEW_RELEASE_TAG, ...staticTags];
  }
  return staticTags;
};

/**
 * Returns a sortable UTC timestamp for release date ordering (0 when unknown).
 */
export const getReleaseSortTimestamp = (lure: Pick<Lure, 'releaseDate' | 'releaseYear'>): number => {
  const parsed = parseReleaseDate(lure.releaseDate, lure.releaseYear);
  if (!parsed) return 0;
  return Date.UTC(parsed.year, (parsed.month || 1) - 1, parsed.day || 1);
};

/**
 * Extracts the release year (YYYY) from releaseDate or releaseYear, or null if unknown.
 */
export const getLureReleaseYear = (
  lure: Pick<Lure, 'releaseDate' | 'releaseYear'>
): number | null => {
  const parsed = parseReleaseDate(lure.releaseDate, lure.releaseYear);
  return parsed ? parsed.year : null;
};

/**
 * Aggregates available release years with lure counts, sorted newest-first.
 */
export const getReleaseYearCounts = (
  lures: readonly Pick<Lure, 'releaseDate' | 'releaseYear'>[]
): { year: number; count: number }[] => {
  const counts = new Map<number, number>();
  for (const lure of lures) {
    const year = getLureReleaseYear(lure);
    if (year !== null) {
      counts.set(year, (counts.get(year) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([year, count]) => ({ year, count }));
};

/** 発売年フィルターを出すのに必要な「発売年があるルアー」の割合 */
export const RELEASE_YEAR_FILTER_MIN_RATIO = 0.5;

/**
 * 発売年フィルターを出すか。発売年の入っているルアーが全体の RELEASE_YEAR_FILTER_MIN_RATIO 未満のあいだは、
 * 選んでも大半のルアーが消えてしまうので出さない。
 */
export const isReleaseYearFilterAvailable = (
  lures: readonly Pick<Lure, 'releaseDate' | 'releaseYear'>[],
  minRatio: number = RELEASE_YEAR_FILTER_MIN_RATIO
): boolean => {
  if (lures.length === 0) return false;
  const withYear = lures.filter((l) => getLureReleaseYear(l) !== null).length;
  return withYear / lures.length >= minRatio;
};

export interface ReleaseYearGroup {
  id: string;
  label: string;
  totalCount: number;
  years: { year: number; count: number }[];
}

/**
 * 発売年の件数を年代ごとにまとめる（2020年代・2010年代・2000年代・1990年代以前）。新しい年代が先。
 */
export const groupReleaseYearsByDecade = (
  yearCounts: readonly { year: number; count: number }[]
): ReleaseYearGroup[] => {
  const groups = new Map<string, { label: string; order: number; years: { year: number; count: number }[] }>();
  for (const item of yearCounts) {
    const isOld = item.year < 2000;
    const decade = Math.floor(item.year / 10) * 10;
    const id = isOld ? 'pre-2000s' : `${decade}s`;
    const label = isOld ? '1990年代以前' : `${decade}年代`;
    const order = isOld ? 1990 : decade;
    let group = groups.get(id);
    if (!group) {
      group = { label, order, years: [] };
      groups.set(id, group);
    }
    group.years.push(item);
  }
  return Array.from(groups.entries())
    .sort((a, b) => b[1].order - a[1].order)
    .map(([id, { label, years }]) => ({
      id,
      label,
      totalCount: years.reduce((sum, y) => sum + y.count, 0),
      years,
    }));
};

/**
 * Evaluates whether a lure matches the release year filter (selected exact years or min/max range).
 * When no year filter is active, lures without a known release year are included.
 */
export const matchesReleaseYearFilter = (
  lure: Pick<Lure, 'releaseDate' | 'releaseYear'>,
  selectedYears: readonly number[],
  minYear: number | null,
  maxYear: number | null
): boolean => {
  const hasSelectedYears = selectedYears.length > 0;
  const hasRange = minYear !== null || maxYear !== null;
  if (!hasSelectedYears && !hasRange) {
    return true;
  }

  const year = getLureReleaseYear(lure);
  if (year === null) {
    return false;
  }

  if (hasSelectedYears) {
    return selectedYears.includes(year);
  }

  if (minYear !== null && year < minYear) return false;
  if (maxYear !== null && year > maxYear) return false;
  return true;
};


