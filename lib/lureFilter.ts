import {
  BodyMaterial,
  BuoyancyType,
  FieldType,
  HookType,
  LureCategory,
  LureColorType,
  RetrieveStyle,
  LureTag,
  PriceRange,
  SwimRange,
  TargetFish,
} from './types';
import type { BrandListItem, LureListItem, LureListVariation } from './listData';
import {
  getEffectiveLureTags,
  getReleaseSortTimestamp,
  getVariationBuoyancy,
  matchesReleaseYearFilter,
} from './utils';

// エリアルアーは 0.3g のマイクロスプーンから 70mm 前後のジョイントミノーまで
export const LENGTH_DEFAULT = { begin: 15, end: 80 };
export const WEIGHT_DEFAULT = { begin: 0.2, end: 8.0 };

export const ALL_BUOYANCIES: BuoyancyType[] = [
  'floating',
  'suspending',
  'slow-sinking',
  'sinking',
  'heavy-sinking',
];

export const ALL_BODY_MATERIALS: BodyMaterial[] = [
  'metal',
  'plastic',
  'balsa',
  'wood',
  'resin',
];

export const ALL_CATEGORIES: LureCategory[] = [
  'spoon',
  'crank',
  'minnow',
  'vibration',
  'bottom',
  'topwater',
  'other',
];

export const ALL_TARGET_FISH: TargetFish[] = [
  'rainbow',
  'donaldson',
  'brown',
  'iwana',
  'yamame',
  'tiger',
];

/** 釣り場タイプ（ポンド/ストリーム）の選択肢 */
export const ALL_FIELD_TYPES: FieldType[] = ['pond', 'stream'];

/** 管理人所持のルアーが1件以上あるか（無いあいだは絞り込みを出さない） */
export function isOwnedFilterAvailable(lures: readonly LureListItem[]): boolean {
  return lures.some((l) => l.owner?.owned);
}

/** 釣り場タイプ（ポンド/ストリーム）の選択肢を表示するしきい値 */
export const FIELD_TYPE_THRESHOLD = 10;

/**
 * fieldType が設定されているルアーの件数をカウントする
 */
export function countFieldTypeLures(lures: readonly LureListItem[]): number {
  return lures.filter((l) => l.fieldType && l.fieldType.length > 0).length;
}

/**
 * fieldType の絞り込み選択肢を表示すべきか（しきい値以上存在するか）を判定する
 */
export function isFieldTypeAvailable(
  lures: readonly LureListItem[],
  threshold: number = FIELD_TYPE_THRESHOLD
): boolean {
  return countFieldTypeLures(lures) >= threshold;
}

/** ニジマス以外の魚種（イロモノ）のルアーがこの件数以上になれば個別魚種選択肢に戻すしきい値 */
export const NON_RAINBOW_FISH_THRESHOLD = 10;

/**
 * ニジマス以外の魚種（ヤマメ・イワナ・ブラウン・タイガー・ドナルドソンなど）が
 * 明記されているルアーの件数をカウントする
 */
export function countNonRainbowLures(lures: readonly LureListItem[]): number {
  return lures.filter((l) => l.targetFish && l.targetFish.some((fish) => fish !== 'rainbow')).length;
}

/**
 * ニジマス以外の魚種がしきい値以上存在するか（魚種別詳細選択肢を表示すべきか）を判定する
 */
export function isDetailedTargetFishAvailable(
  lures: readonly LureListItem[],
  threshold: number = NON_RAINBOW_FISH_THRESHOLD
): boolean {
  return countNonRainbowLures(lures) >= threshold;
}

export const ALL_SWIM_RANGES: SwimRange[] = ['surface', 'shallow', 'mid', 'deep', 'bottom'];

export const ALL_HOOK_TYPES: HookType[] = ['single', 'double', 'treble', 'hookless'];

export const ALL_RETRIEVE_STYLES: RetrieveStyle[] = ['steady', 'dead-slow', 'twitch', 'stop-and-go', 'lift-fall', 'bottom-bump', 'drift'];

export const ALL_COLOR_TYPES: LureColorType[] = ['metallic', 'appeal', 'natural', 'dark', 'pellet', 'glow'];

export const ALL_PRICE_RANGES: PriceRange[] = ['entry', 'mid', 'high', 'premium'];

export type LureSortOption =
  | 'recommended'
  | 'release-desc'
  | 'length-asc'
  | 'length-desc'
  | 'weight-asc'
  | 'weight-desc'
  | 'name-asc';

export type FilteredLure = LureListItem & {
  matchedVariations: LureListVariation[];
};

export interface LureFilterCriteria {
  selectedBrands: readonly string[];
  allBrandsCount: number;
  selectedBuoyancies: readonly BuoyancyType[];
  selectedMaterials: readonly BodyMaterial[];
  selectedCategories: readonly LureCategory[];
  selectedTargetFish: readonly TargetFish[];
  /** イロモノ対応（ニジマス以外を明記）のルアーに絞り込む */
  nonRainbowOnly?: boolean;
  /** 釣り場タイプ（空 = すべて。選んだ釣り場タイプのいずれかに対応するルアー） */
  selectedFieldTypes?: readonly FieldType[];
  selectedSwimRanges: readonly SwimRange[];
  /** 標準フック仕様（空 = すべて） */
  selectedHookTypes?: readonly HookType[];
  /** シングルフック標準のルアーに絞り込む */
  singleHookOnly?: boolean;
  /** バーブレス（メーカー明記）のルアーに絞り込む */
  barblessOnly?: boolean;
  /** 管理人所持のルアーに絞り込む */
  ownedOnly?: boolean;
  /** 持っているカラー系統（空 = すべて。選んだ系統の色が 1 色でもあるルアー） */
  selectedColorTypes?: readonly LureColorType[];
  /** 得意な操作（空 = すべて。選んだ操作のどれかが得意なルアー） */
  selectedRetrieveStyles?: readonly RetrieveStyle[];
  selectedPriceRanges: readonly PriceRange[];
  selectedReleaseYears: readonly number[];
  minReleaseYear: number | null;
  maxReleaseYear: number | null;
  selectedTags: readonly LureTag[];
  lengthRange: { begin: number; end: number };
  weightRange: { begin: number; end: number };
  sortBy: LureSortOption;
  today: Date;
}

/**
 * ルアー一覧を指定条件で絞り込み、マッチしたバリエーション付きでソートして返す純粋関数。
 */
export function filterAndSortLures(
  allLures: readonly LureListItem[],
  brandIdToPriceRange: ReadonlyMap<string, BrandListItem['priceRange']>,
  criteria: LureFilterCriteria
): FilteredLure[] {
  const {
    selectedBrands,
    allBrandsCount,
    selectedBuoyancies,
    selectedMaterials,
    selectedCategories,
    selectedTargetFish,
    nonRainbowOnly = false,
    selectedFieldTypes = [],
    selectedSwimRanges,
    selectedHookTypes = [],
    singleHookOnly = false,
    barblessOnly = false,
    ownedOnly = false,
    selectedColorTypes = [],
    selectedRetrieveStyles = [],
    selectedPriceRanges,
    selectedReleaseYears,
    minReleaseYear,
    maxReleaseYear,
    selectedTags,
    lengthRange,
    weightRange,
    sortBy,
    today,
  } = criteria;

  const isAllBrandsSelected = selectedBrands.length === allBrandsCount;
  const isAllBuoyanciesSelected = selectedBuoyancies.length === ALL_BUOYANCIES.length;
  const isAllMaterialsSelected = selectedMaterials.length === ALL_BODY_MATERIALS.length;
  const isAllCategoriesSelected = selectedCategories.length === ALL_CATEGORIES.length;
  const isAllPriceRangesSelected = selectedPriceRanges.length === ALL_PRICE_RANGES.length;

  const selectedBrandsSet = new Set(selectedBrands);
  const selectedBuoyanciesSet = new Set(selectedBuoyancies);
  const selectedMaterialsSet = new Set(selectedMaterials);
  const selectedCategoriesSet = new Set(selectedCategories);
  const selectedPriceRangesSet = new Set(selectedPriceRanges);

  const minLen = lengthRange.begin;
  const maxLen = lengthRange.end;
  const minW = weightRange.begin;
  const maxW = weightRange.end;

  const result: FilteredLure[] = [];

  for (let i = 0; i < allLures.length; i++) {
    const lure = allLures[i];

    if (!isAllBrandsSelected && !selectedBrandsSet.has(lure.brandId)) continue;
    if (!isAllMaterialsSelected && !selectedMaterialsSet.has(lure.bodyMaterial)) continue;
    if (!isAllCategoriesSelected && !selectedCategoriesSet.has(lure.category)) continue;

    if (!isAllPriceRangesSelected) {
      const priceRange = brandIdToPriceRange.get(lure.brandId);
      if (priceRange && !selectedPriceRangesSet.has(priceRange)) continue;
    }

    // Release year filter (exact years or min/max range)
    if (!matchesReleaseYearFilter(lure, selectedReleaseYears, minReleaseYear, maxReleaseYear)) {
      continue;
    }

    // Target fish filter (イロモノ対応トグル、または魚種別ORマッチ)
    if (nonRainbowOnly) {
      const hasNonRainbow = lure.targetFish && lure.targetFish.some((fish) => fish !== 'rainbow');
      if (!hasNonRainbow) continue;
    } else if (selectedTargetFish.length > 0) {
      const hasTarget = selectedTargetFish.some((fish) => lure.targetFish.includes(fish));
      if (!hasTarget) continue;
    }

    // Field type filter (OR match when selected)
    if (selectedFieldTypes.length > 0) {
      if (!lure.fieldType || lure.fieldType.length === 0) continue;
      const hasFieldType = selectedFieldTypes.some((f) => lure.fieldType!.includes(f));
      if (!hasFieldType) continue;
    }

    // Stream scale filter (OR match when selected)
    if (selectedSwimRanges.length > 0) {
      if (!lure.swimRange || lure.swimRange.length === 0) continue;
      const hasScale = selectedSwimRanges.some((s) => lure.swimRange!.includes(s));
      if (!hasScale) continue;
    }

    // Hook filter (singleHookOnly, barblessOnly, selectedHookTypes)
    if (singleHookOnly && lure.hookType !== 'single') continue;
    if (barblessOnly && !lure.barbless) continue;

    // 管理人所持（data/owner.json）
    if (ownedOnly && !lure.owner?.owned) continue;
    if (selectedHookTypes.length > 0) {
      if (!lure.hookType || !selectedHookTypes.includes(lure.hookType)) continue;
    }

    // Retrieve style filter (OR match)
    if (selectedRetrieveStyles.length > 0) {
      if (!lure.retrieveStyle || !selectedRetrieveStyles.some((r) => lure.retrieveStyle!.includes(r))) continue;
    }

    // Color type filter (OR match: the lure has at least one color of a selected type)
    if (selectedColorTypes.length > 0) {
      if (!lure.colorTypes || !selectedColorTypes.some((t) => lure.colorTypes!.includes(t))) continue;
    }

    // Opt-in tag quick filter (AND logic, including dynamic '新作' tag)
    if (selectedTags.length > 0) {
      const effectiveTags = getEffectiveLureTags(lure, today);
      if (effectiveTags.length === 0) continue;
      let matchesAllTags = true;
      for (let k = 0; k < selectedTags.length; k++) {
        if (!effectiveTags.includes(selectedTags[k])) {
          matchesAllTags = false;
          break;
        }
      }
      if (!matchesAllTags) continue;
    }

    // Filter variations by buoyancy + length + weight
    const matchedVariations: LureListVariation[] = [];
    for (let j = 0; j < lure.variations.length; j++) {
      const v = lure.variations[j];
      const vBuoyancy = getVariationBuoyancy(lure, v);
      if (!isAllBuoyanciesSelected && !selectedBuoyanciesSet.has(vBuoyancy)) continue;
      // 全長非公表（スプーン等）のバリエーションは全長条件では除外しない
      const lengthOk = v.lengthMm === undefined || (v.lengthMm >= minLen && v.lengthMm <= maxLen);
      if (lengthOk && v.weightG >= minW && v.weightG <= maxW) {
        matchedVariations.push(v);
      }
    }

    if (matchedVariations.length > 0) {
      result.push({
        ...lure,
        matchedVariations,
      });
    }
  }

  // Apply sort
  if (sortBy !== 'recommended') {
    result.sort((a, b) => {
      const aMinLen = minLength(a.matchedVariations, Infinity);
      const bMinLen = minLength(b.matchedVariations, Infinity);
      const aMaxLen = maxLength(a.matchedVariations, -Infinity);
      const bMaxLen = maxLength(b.matchedVariations, -Infinity);
      const aMinW = Math.min(...a.matchedVariations.map((v) => v.weightG));
      const bMinW = Math.min(...b.matchedVariations.map((v) => v.weightG));
      const aMaxW = Math.max(...a.matchedVariations.map((v) => v.weightG));
      const bMaxW = Math.max(...b.matchedVariations.map((v) => v.weightG));

      switch (sortBy) {
        case 'release-desc': {
          const diff = getReleaseSortTimestamp(b) - getReleaseSortTimestamp(a);
          if (diff !== 0) return diff;
          return (a.nameJa || a.name).localeCompare(b.nameJa || b.name, 'ja');
        }
        case 'length-asc':
          return compareNumbers(aMinLen, bMinLen);
        case 'length-desc':
          return compareNumbers(bMaxLen, aMaxLen);
        case 'weight-asc':
          return aMinW - bMinW;
        case 'weight-desc':
          return bMaxW - aMaxW;
        case 'name-asc':
          return (a.nameJa || a.name).localeCompare(b.nameJa || b.name, 'ja');
        default:
          return 0;
      }
    });
  }

  return result;
}

function knownLengths(variations: readonly LureListVariation[]): number[] {
  return variations.map((v) => v.lengthMm).filter((n): n is number => typeof n === 'number');
}

function minLength(variations: readonly LureListVariation[], fallback: number): number {
  const lengths = knownLengths(variations);
  return lengths.length > 0 ? Math.min(...lengths) : fallback;
}

function maxLength(variations: readonly LureListVariation[], fallback: number): number {
  const lengths = knownLengths(variations);
  return lengths.length > 0 ? Math.max(...lengths) : fallback;
}

/** 全長不明（±Infinity）同士を NaN にせず比較する。不明なものは常に末尾へ回る */
function compareNumbers(x: number, y: number): number {
  if (x === y) return 0;
  return x < y ? -1 : 1;
}
