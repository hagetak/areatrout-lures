import type { LureCategory, RetrieveStyle, SwimRange } from './types';
import type { BrandListItem, LureListItem } from './listData';
import { CATEGORY_LABELS } from './labels';
import {
  ALL_CATEGORIES,
  LENGTH_DEFAULT,
  WEIGHT_DEFAULT,
  filterAndSortLures,
  type FilteredLure,
} from './lureFilter';

/**
 * 静的ページを生成するための最小該当ルアー件数。
 * 該当件数がこれ未満のシナリオは薄いコンテンツになるため専用ページを生成しない。
 */
export const MIN_SCENARIO_LURES = 5;

/**
 * 「シチュエーションから探す」のプリセット。
 * 管理釣り場でよく使われるローテーションの目安を、比較ツールの絞り込み条件（種別・自重・泳層・得意な操作）に置き換えたもの。
 * 決めつけではなく入口なので、適用後に条件はいつでも変えられる。値を変えるときは説明文も合わせて直す。
 */
export interface Scenario {
  id: string;
  label: string;
  /** チップの下に出す短い説明（何を絞り込んだか） */
  description: string;
  categories?: LureCategory[];
  weightRange?: { begin: number; end: number };
  swimRanges?: SwimRange[];
  retrieveStyles?: RetrieveStyle[];
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'post-stock',
    label: '放流直後・朝イチ',
    description: '上ずった活性の高い魚向け。2g前後以上のスプーンで表層〜上層を手早く探る目安です。',
    categories: ['spoon'],
    weightRange: { begin: 1.8, end: 4.0 },
    swimRanges: ['surface', 'shallow'],
  },
  {
    id: 'minnowing',
    label: 'ミノーイング・イロモノ',
    description: 'トゥイッチやストップ&ゴーで反応させるエリアミノー。ダートに反応しやすいヤマメ・イワナなどのイロモノ狙いにも。',
    categories: ['minnow'],
    retrieveStyles: ['twitch', 'stop-and-go'],
  },
  {
    id: 'midday',
    label: '日中・中層',
    description: '落ち着いた魚が中層に散ったとき。1〜2.5gのスプーンと、中層を引けるクランクの目安です。',
    categories: ['spoon', 'crank'],
    weightRange: { begin: 1.0, end: 2.5 },
    swimRanges: ['mid'],
  },
  {
    id: 'pressured',
    label: 'スレた午後',
    description: '反応が落ちた時間帯。1.5g以下の軽いスプーンや小粒クランクでゆっくり見せる目安です。',
    categories: ['spoon', 'crank'],
    weightRange: { begin: 0.2, end: 1.5 },
  },
  {
    id: 'bottom',
    label: 'ボトム狙い',
    description: '底に沈んだ魚をリフト&フォールやボトムバンプで狙う。ボトム対応のスプーン・バイブ・ボトムプラグ・ミノーです。',
    categories: ['spoon', 'vibration', 'bottom', 'minnow'],
    swimRanges: ['bottom'],
  },
  {
    id: 'surface-plug',
    label: '表層・巻きのプラグ',
    description: '水面直下を意識した魚向け。表層〜上層を引けるクランク・ミノー・トップです。',
    categories: ['crank', 'minnow', 'topwater'],
    swimRanges: ['surface', 'shallow'],
  },
];

export function findScenario(id: string | null | undefined): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

/**
 * 指定したシナリオの絞り込み条件に合致するルアーを取得する。
 */
export function getLuresForScenario(
  scenario: Scenario,
  allLures: readonly LureListItem[],
  allBrands: readonly Pick<BrandListItem, 'id' | 'priceRange'>[]
): FilteredLure[] {
  const priceMap = new Map(allBrands.map((b) => [b.id, b.priceRange]));

  return filterAndSortLures(allLures, priceMap, {
    selectedBrands: allBrands.map((b) => b.id),
    allBrandsCount: allBrands.length,
    selectedBuoyancies: ['floating', 'suspending', 'slow-sinking', 'sinking', 'heavy-sinking'],
    selectedMaterials: ['metal', 'plastic', 'balsa', 'wood', 'resin'],
    selectedCategories: scenario.categories ?? ALL_CATEGORIES,
    selectedTargetFish: [],
    selectedSwimRanges: scenario.swimRanges ?? [],
    selectedRetrieveStyles: scenario.retrieveStyles ?? [],
    selectedPriceRanges: ['entry', 'mid', 'high', 'premium'],
    selectedReleaseYears: [],
    minReleaseYear: null,
    maxReleaseYear: null,
    selectedTags: [],
    lengthRange: LENGTH_DEFAULT,
    weightRange: scenario.weightRange ?? WEIGHT_DEFAULT,
    sortBy: 'recommended',
    today: new Date(),
  });
}

/**
 * 該当ルアーが指定件数（デフォルト5件）以上ある、静的ページ生成対象のシナリオ一覧を返す。
 */
export function getScenariosWithMinLures(
  allLures: readonly LureListItem[],
  allBrands: readonly Pick<BrandListItem, 'id' | 'priceRange'>[],
  minCount: number = MIN_SCENARIO_LURES
): Scenario[] {
  return SCENARIOS.filter((scenario) => {
    const matched = getLuresForScenario(scenario, allLures, allBrands);
    return matched.length >= minCount;
  });
}

export interface ScenarioLuresByCategory {
  category: LureCategory;
  categoryLabel: string;
  lures: FilteredLure[];
}

/**
 * シナリオ該当ルアーを種類（カテゴリ）ごとにグループ化して返す。
 * カテゴリの並び順は ALL_CATEGORIES（スプーン・クランク・ミノー・バイブ・ボトム・トップ・その他）に従う。
 */
export function groupScenarioLuresByCategory(
  lures: readonly FilteredLure[]
): ScenarioLuresByCategory[] {
  const map = new Map<LureCategory, FilteredLure[]>();
  for (const lure of lures) {
    const list = map.get(lure.category);
    if (list) {
      list.push(lure);
    } else {
      map.set(lure.category, [lure]);
    }
  }

  const result: ScenarioLuresByCategory[] = [];
  for (const category of ALL_CATEGORIES) {
    const categoryLures = map.get(category);
    if (categoryLures && categoryLures.length > 0) {
      result.push({
        category,
        categoryLabel: CATEGORY_LABELS[category] ?? category,
        lures: categoryLures,
      });
    }
  }
  return result;
}
