import { Brand, Lure, LureVariation } from './types';

export interface SpoonPlotPoint {
  lureSlug: string;
  lureName: string;
  lureNameJa?: string;
  brandId: string;
  brandName: string;
  brandNameJa?: string;
  weightG: number;
  variationName: string;
  offsetY: number;
}

export interface SpoonBrandRow {
  brandId: string;
  brandName: string;
  brandNameJa?: string;
  brandSlug: string;
  points: SpoonPlotPoint[];
  lures: Lure[];
}

export interface SpoonWeightChartData {
  minWeight: number;
  maxWeight: number;
  step: number;
  brands: SpoonBrandRow[];
  totalSpoons: number;
  totalVariations: number;
}

export interface SpoonWeightRangeDef {
  id: string;
  label: string;
  title: string;
  description: string;
  minWeight?: number;
  maxWeight?: number;
}

export interface SpoonWeightRangeItem {
  lure: Lure;
  brand: Brand;
  matchedVariations: LureVariation[];
}

export interface SpoonWeightRangeGroup {
  definition: SpoonWeightRangeDef;
  items: SpoonWeightRangeItem[];
}

export interface SimilarWeightSpoon {
  lure: Lure;
  brandName: string;
  matchedVariations: LureVariation[];
  minWeightDiff: number;
}

/**
 * 重さ帯の定義（〜0.8g／0.8〜1.2g／1.2〜1.8g／1.8〜2.5g／2.5g〜）
 */
export const SPOON_WEIGHT_RANGES: readonly SpoonWeightRangeDef[] = [
  {
    id: 'under-0-8',
    label: '〜0.8g',
    title: '〜0.8g（マイクロスプーン・表層スレ鱒攻略）',
    description: 'プレッシャーの高い管理釣り場や、水面直下をデッドスローに誘いたいタフコンディションに効くマイクロサイズ。',
    maxWeight: 0.8,
  },
  {
    id: '0-8-to-1-2',
    label: '0.8〜1.2g',
    title: '0.8〜1.2g（1g前後・表層〜中層・喰わせ重視）',
    description: '放流魚が落ち着いた後のセカンド〜サードローテーションや、1g前後の適度な飛距離と喰わせを両立するウエイト。',
    minWeight: 0.8,
    maxWeight: 1.2,
  },
  {
    id: '1-2-to-1-8',
    label: '1.2〜1.8g',
    title: '1.2〜1.8g（1.5g前後・オールラウンド・パイロット）',
    description: 'エリアトラウトで最も基準となる中心的なウエイト帯。状況把握（サーチ）や幅広いレンジ攻略に必須の定番。',
    minWeight: 1.2,
    maxWeight: 1.8,
  },
  {
    id: '1-8-to-2-5',
    label: '1.8〜2.5g',
    title: '1.8〜2.5g（2g前後・放流直後・強アピール・ボトム）',
    description: '放流直後の高活性鱒を素早く獲る手返し重視の釣りや、広めのポンドで沖のボトム・中層をしっかり探れる重さ帯。',
    minWeight: 1.8,
    maxWeight: 2.5,
  },
  {
    id: 'over-2-5',
    label: '2.5g〜',
    title: '2.5g〜（ヘビースプーン・大規模ポンド・強風・ディープ）',
    description: '大規模ポンドでの大遠投、強風時の飛距離確保、ディープ（深場）のボトム攻略に欠かせない重量級スプーン。',
    minWeight: 2.5,
  },
] as const;

/**
 * 全ルアーの中からスプーン（category === 'spoon'）のみを抽出する。
 */
export function getAllSpoons(lures: Lure[]): Lure[] {
  return lures.filter((lure) => lure.category === 'spoon');
}

/**
 * ウエイト値が指定された重さ帯（minWeight〜maxWeight）に含まれるか判定する。
 * 浮動小数点の丸め誤差（0.8000000000000002など）を考慮して小数第2位で判定する。
 */
export function isVariationInWeightRange(
  weight: number,
  minWeight?: number,
  maxWeight?: number
): boolean {
  if (typeof weight !== 'number' || Number.isNaN(weight)) {
    return false;
  }
  const rounded = Math.round(weight * 100) / 100;
  if (minWeight !== undefined && maxWeight !== undefined) {
    return rounded >= minWeight && rounded <= maxWeight;
  }
  if (minWeight !== undefined) {
    return rounded >= minWeight;
  }
  if (maxWeight !== undefined) {
    return rounded <= maxWeight;
  }
  return true;
}

/**
 * 重さ帯ごとのスプーン一覧グループを生成する。
 */
export function groupSpoonsByWeightRange(
  allLures: Lure[],
  allBrands: Brand[]
): SpoonWeightRangeGroup[] {
  const spoons = getAllSpoons(allLures);
  const brandMap = new Map(allBrands.map((b) => [b.id, b]));

  return SPOON_WEIGHT_RANGES.map((def) => {
    const items: SpoonWeightRangeItem[] = [];

    for (const spoon of spoons) {
      const brand = brandMap.get(spoon.brandId);
      if (!brand) continue;

      const matchedVariations = (spoon.variations || []).filter((v) =>
        isVariationInWeightRange(v.weightG, def.minWeight, def.maxWeight)
      );

      if (matchedVariations.length > 0) {
        items.push({
          lure: spoon,
          brand,
          matchedVariations,
        });
      }
    }

    // ブランド名順、ルアー名順でソート
    items.sort((a, b) => {
      const brandCompare = a.brand.name.localeCompare(b.brand.name);
      if (brandCompare !== 0) return brandCompare;
      return a.lure.name.localeCompare(b.lure.name);
    });

    return {
      definition: def,
      items,
    };
  });
}

/**
 * スプーンの早見表（SVGチャート）用の構造化データを構築する。
 * メーカーごとに1行とし、0.1g刻みの横軸に各スプーンの重さ展開を点で並べる。
 * 同一メーカーで同じ重さ・近接する重さの点は y 方向へ分散（ジッター）させて重なりを防ぐ。
 */
export function buildSpoonWeightChartData(
  allLures: Lure[],
  allBrands: Brand[],
  options?: {
    minWeight?: number;
    maxWeight?: number;
    step?: number;
    jitterSpacing?: number;
  }
): SpoonWeightChartData {
  const spoons = getAllSpoons(allLures);
  const brandMap = new Map(allBrands.map((b) => [b.id, b]));

  let maxObservedWeight = 0;
  for (const spoon of spoons) {
    for (const variation of spoon.variations || []) {
      if (typeof variation.weightG === 'number' && !Number.isNaN(variation.weightG)) {
        if (variation.weightG > maxObservedWeight) {
          maxObservedWeight = variation.weightG;
        }
      }
    }
  }

  const minWeight = options?.minWeight ?? 0.0;
  const maxWeight = options?.maxWeight ?? Math.max(4.0, Math.ceil(maxObservedWeight * 2) / 2);
  const step = options?.step ?? 0.1;
  const jitterSpacing = options?.jitterSpacing ?? 10;

  // スプーンを展開しているメーカーを抽出
  // スプーン数の多い順、さらにブランド名順
  const brandSpoonCount = new Map<string, number>();
  for (const spoon of spoons) {
    brandSpoonCount.set(spoon.brandId, (brandSpoonCount.get(spoon.brandId) ?? 0) + 1);
  }

  const brandIds = Array.from(brandSpoonCount.keys()).sort((a, b) => {
    const countDiff = (brandSpoonCount.get(b) ?? 0) - (brandSpoonCount.get(a) ?? 0);
    if (countDiff !== 0) return countDiff;
    const bA = brandMap.get(a);
    const bB = brandMap.get(b);
    return (bA?.name ?? a).localeCompare(bB?.name ?? b);
  });

  let totalVariations = 0;

  const brands: SpoonBrandRow[] = brandIds.map((brandId) => {
    const brand = brandMap.get(brandId);
    const brandSpoons = spoons.filter((s) => s.brandId === brandId);

    // 全バリエーションを展開
    const rawPoints: {
      lureSlug: string;
      lureName: string;
      lureNameJa?: string;
      brandId: string;
      brandName: string;
      brandNameJa?: string;
      weightG: number;
      variationName: string;
    }[] = [];

    for (const spoon of brandSpoons) {
      for (const variation of spoon.variations || []) {
        if (typeof variation.weightG === 'number' && !Number.isNaN(variation.weightG)) {
          totalVariations += 1;
          rawPoints.push({
            lureSlug: spoon.slug,
            lureName: spoon.name,
            lureNameJa: spoon.nameJa,
            brandId: brand?.id ?? brandId,
            brandName: brand?.name ?? brandId,
            brandNameJa: brand?.nameJa,
            weightG: variation.weightG,
            variationName: variation.name,
          });
        }
      }
    }

    // 重さ順にソート
    rawPoints.sort((a, b) => a.weightG - b.weightG || a.lureName.localeCompare(b.lureName));

    // 同一重さ（±0.03g以内）の点をグループ化して yOffset を分散
    const points: SpoonPlotPoint[] = [];
    let i = 0;
    while (i < rawPoints.length) {
      let j = i + 1;
      while (
        j < rawPoints.length &&
        Math.abs(rawPoints[j].weightG - rawPoints[i].weightG) < 0.03
      ) {
        j++;
      }
      const groupSize = j - i;
      for (let k = 0; k < groupSize; k++) {
        const item = rawPoints[i + k];
        // groupSize = 1 -> 0
        // groupSize = 2 -> -5, +5
        // groupSize = 3 -> -10, 0, +10
        const offsetY = (k - (groupSize - 1) / 2) * jitterSpacing;
        points.push({
          ...item,
          offsetY,
        });
      }
      i = j;
    }

    return {
      brandId,
      brandName: brand?.name ?? brandId,
      brandNameJa: brand?.nameJa,
      brandSlug: brand?.slug ?? brandId,
      points,
      lures: brandSpoons,
    };
  });

  return {
    minWeight,
    maxWeight,
    step,
    brands,
    totalSpoons: spoons.length,
    totalVariations,
  };
}

/**
 * スプーンの詳細ページ向けに、「同じくらいの重さ（±0.2g）の他社スプーン」を最大 limit 件（デフォルト6件）取得する。
 * - 対象がスプーンでない場合は空配列を返す。
 * - 他社（brandId が異なる）のスプーンのみが対象。
 * - ターゲットのいずれかの重さと候補のいずれかの重さの差が 0.2g 以内のものを抽出。
 * - 最小差が小さい順、合致バリエーション数が多い順、発売日が新しい順でソート。
 */
export function getSimilarWeightSpoons(
  target: Lure,
  allLures: Lure[],
  allBrands: Brand[],
  limit = 6
): SimilarWeightSpoon[] {
  if (target.category !== 'spoon') {
    return [];
  }

  const brandMap = new Map(allBrands.map((b) => [b.id, b.nameJa || b.name]));

  const targetWeights = (target.variations || [])
    .map((v) => v.weightG)
    .filter((w): w is number => typeof w === 'number' && !Number.isNaN(w));

  if (targetWeights.length === 0) {
    return [];
  }

  const candidates = allLures.filter(
    (l) => l.category === 'spoon' && l.brandId !== target.brandId && l.slug !== target.slug
  );

  const results: SimilarWeightSpoon[] = [];

  for (const candidate of candidates) {
    const matched: LureVariation[] = [];
    let minDiff = Infinity;

    for (const cv of candidate.variations || []) {
      if (typeof cv.weightG !== 'number' || Number.isNaN(cv.weightG)) continue;

      let closestDiff = Infinity;
      for (const tw of targetWeights) {
        const diff = Math.round(Math.abs(tw - cv.weightG) * 100) / 100;
        if (diff < closestDiff) {
          closestDiff = diff;
        }
      }

      // ±0.2g 判定（浮動小数点数誤差を考慮）
      if (closestDiff <= 0.2001) {
        matched.push(cv);
        if (closestDiff < minDiff) {
          minDiff = closestDiff;
        }
      }
    }

    if (matched.length > 0) {
      results.push({
        lure: candidate,
        brandName: brandMap.get(candidate.brandId) || candidate.brandId,
        matchedVariations: matched,
        minWeightDiff: minDiff,
      });
    }
  }

  // 1. 最小ウエイト差昇順
  // 2. マッチしたサイズ数降順
  // 3. 発売日降順
  // 4. slug 昇順
  results.sort((a, b) => {
    if (Math.abs(a.minWeightDiff - b.minWeightDiff) > 0.001) {
      return a.minWeightDiff - b.minWeightDiff;
    }
    if (b.matchedVariations.length !== a.matchedVariations.length) {
      return b.matchedVariations.length - a.matchedVariations.length;
    }
    const dateA =
      a.lure.releaseDate || (a.lure.releaseYear ? `${a.lure.releaseYear}-01-01` : '0000-00-00');
    const dateB =
      b.lure.releaseDate || (b.lure.releaseYear ? `${b.lure.releaseYear}-01-01` : '0000-00-00');
    if (dateA !== dateB) {
      return dateB.localeCompare(dateA);
    }
    return a.lure.slug.localeCompare(b.lure.slug);
  });

  return results.slice(0, limit);
}
