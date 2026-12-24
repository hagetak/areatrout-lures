import type { Lure, LureVariation } from './types';
import type { LureListItem, LureListVariation } from './listData';
import { mapCategoryToJapanese } from './utils';

export type AnyLure = Lure | LureListItem;
export type AnyVariation = LureVariation | LureListVariation;

export interface StarterItem<T = AnyLure> {
  lure: T;
  reason: string;
  matchedVariation?: AnyVariation;
  targetWeightG?: number;
  role: string;
}

export interface StarterSet<T = AnyLure> {
  id: 'spoon-5' | 'spoon-plug-7';
  title: string;
  description: string;
  items: StarterItem<T>[];
}

interface SpoonSlotDef {
  id: string;
  min: number;
  max: number;
  ideal: number;
  label: string;
}

interface PlugSlotDef {
  id: 'surface' | 'mid' | 'bottom';
  label: string;
  match: (lure: AnyLure) => boolean;
}

const SPOON_SLOTS_5: readonly SpoonSlotDef[] = [
  { id: 'heavy', min: 2.0, max: 4.0, ideal: 2.4, label: '重め（放流・遠投）' },
  { id: 'mid-heavy', min: 1.7, max: 2.1, ideal: 1.8, label: '中重め（セカンド）' },
  { id: 'standard', min: 1.3, max: 1.6, ideal: 1.5, label: '標準（パイロット）' },
  { id: 'light', min: 0.9, max: 1.2, ideal: 1.0, label: '軽め（喰わせ）' },
  { id: 'micro', min: 0.1, max: 0.8, ideal: 0.6, label: 'マイクロ（スレ・表層）' },
] as const;

const SPOON_SLOTS_4: readonly SpoonSlotDef[] = [
  { id: 'heavy', min: 1.8, max: 4.0, ideal: 2.2, label: '重め（放流・遠投）' },
  { id: 'standard', min: 1.3, max: 1.7, ideal: 1.5, label: '標準（パイロット）' },
  { id: 'light', min: 0.9, max: 1.2, ideal: 1.0, label: '軽め（喰わせ）' },
  { id: 'micro', min: 0.1, max: 0.8, ideal: 0.6, label: 'マイクロ（スレ・表層）' },
] as const;

const PLUG_SLOTS_3: readonly PlugSlotDef[] = [
  {
    id: 'surface',
    label: '表層プラグ',
    match: (lure) => Boolean(lure.swimRange?.some((r) => r === 'surface' || r === 'shallow')),
  },
  {
    id: 'mid',
    label: '中層プラグ',
    match: (lure) => Boolean(lure.swimRange?.includes('mid')),
  },
  {
    id: 'bottom',
    label: 'ボトムプラグ',
    match: (lure) => Boolean(lure.swimRange?.includes('bottom') || lure.category === 'bottom'),
  },
] as const;

/**
 * ルアーに購入リンク（または ASIN / 楽天商品コード）があるか判定する。
 */
export function hasPurchaseLink(lure: AnyLure): boolean {
  return (
    lure.variations?.some((v) => {
      const hasAmz = Boolean(v.amazonLink?.trim());
      const hasRak = Boolean(v.rakutenLink?.trim());
      const hasAsin = Boolean(v.asin?.trim());
      const hasCode = Boolean('rakutenItemCode' in v && (v as { rakutenItemCode?: string }).rakutenItemCode?.trim());
      return hasAmz || hasRak || hasAsin || hasCode;
    }) || false
  );
}

/**
 * スプーンの「なぜこれが入っているか」をデータから1行で組み立てる。
 * データに無い評価や数字は含めない。
 */
export function buildSpoonReason(lure: AnyLure, weightG: number): string {
  const weightStr = weightG % 1 === 0 ? weightG.toFixed(1) : String(weightG);
  let weightDesc = 'スプーン';
  if (weightG >= 2.0) {
    weightDesc = '重めのスプーン';
  } else if (weightG <= 0.8) {
    weightDesc = '軽量マイクロスプーン';
  }

  const tags = lure.tags || [];
  const swimRange = lure.swimRange || [];

  let purpose = '';
  if (weightG >= 1.8 && tags.includes('放流狙い') && (swimRange.includes('surface') || swimRange.includes('shallow'))) {
    purpose = '放流直後の表層向け';
  } else if (weightG >= 1.8 && tags.includes('放流狙い')) {
    purpose = '放流直後の高活性魚狙い向け';
  } else if (weightG <= 0.8 && tags.includes('スレ対策')) {
    purpose = 'プレッシャーの高い時間帯のスレ対策向け';
  } else if (weightG <= 0.8) {
    purpose = '食い渋った時間帯や水面付近のスレ鱒攻略向け';
  } else if (tags.includes('ボトム攻略') || (swimRange.length === 1 && swimRange[0] === 'bottom')) {
    purpose = '底付近に沈んだ魚を狙うボトム向け';
  } else if (tags.includes('デッドスロー対応')) {
    purpose = '超低速巻き（デッドスロー）対応向け';
  } else if (tags.includes('放流狙い')) {
    purpose = '活性の高い時間帯のサーチ向け';
  } else if (tags.includes('スレ対策')) {
    purpose = 'プレッシャーの高い時間帯の喰わせ向け';
  } else if (swimRange.includes('surface') && swimRange.includes('bottom')) {
    purpose = '表層からボトムまで幅広いレンジサーチ向け';
  } else if (swimRange.includes('surface') || swimRange.includes('shallow')) {
    purpose = '表層〜浅めのレンジ攻略向け';
  } else if (swimRange.includes('bottom')) {
    purpose = '中層からボトム付近の攻略向け';
  } else if (swimRange.includes('mid')) {
    purpose = '中層を一定の速度で探るパイロット向け';
  } else {
    purpose = '基本のただ巻きローテーション向け';
  }

  return `${weightStr}g 前後の${weightDesc}。${purpose}`;
}

/**
 * プラグの「なぜこれが入っているか」をデータから1行で組み立てる。
 * データに無い評価や数字は含めない。
 */
export function buildPlugReason(lure: AnyLure, targetRange: 'surface' | 'mid' | 'bottom'): string {
  const catName = mapCategoryToJapanese(lure.category);

  if (targetRange === 'surface') {
    return `表層（水面直下）を一定の層で泳ぐ${catName}。活性の高い魚や表層の攻略向け`;
  }
  if (targetRange === 'mid') {
    return `中層レンジをキープして引ける${catName}。日中の基本レンジ攻略向け`;
  }
  if (targetRange === 'bottom') {
    return `底（ボトム）に着底させて誘う${catName}。底に魚が沈んだ時間帯のボトム攻略向け`;
  }
  return `${catName}。各レンジの攻略向け`;
}

interface CandidateSpoon<T extends AnyLure> {
  lure: T;
  variation: AnyVariation;
  diff: number;
  inRange: boolean;
}

function selectSpoonForSlot<T extends AnyLure>(
  availableSpoons: T[],
  slot: SpoonSlotDef,
  selectedBrandCount: Map<string, number>
): { lure: T; variation: AnyVariation } | undefined {
  if (availableSpoons.length === 0) return undefined;

  const candidates: CandidateSpoon<T>[] = availableSpoons.map((lure) => {
    let bestV = lure.variations[0];
    let minDiff = Infinity;
    for (const v of lure.variations) {
      const diff = Math.abs(v.weightG - slot.ideal);
      if (diff < minDiff) {
        minDiff = diff;
        bestV = v;
      }
    }
    const inRange = bestV.weightG >= slot.min && bestV.weightG <= slot.max;
    return { lure, variation: bestV, diff: minDiff, inRange };
  });

  const inRangeCandidates = candidates.filter((c) => c.inRange);
  const pool = inRangeCandidates.length > 0 ? inRangeCandidates : candidates;

  pool.sort((a, b) => {
    // 1. メーカー分散（既に選ばれたルアー数が少ないメーカーを優先）
    const brandCountA = selectedBrandCount.get(a.lure.brandId) || 0;
    const brandCountB = selectedBrandCount.get(b.lure.brandId) || 0;
    if (brandCountA !== brandCountB) return brandCountA - brandCountB;

    // 2. 理想重量との差の小ささ
    if (Math.abs(a.diff - b.diff) > 0.001) return a.diff - b.diff;

    // 3. 購入リンクの有無（あり優先）
    const linkA = hasPurchaseLink(a.lure) ? 1 : 0;
    const linkB = hasPurchaseLink(b.lure) ? 1 : 0;
    if (linkA !== linkB) return linkB - linkA;

    // 4. slug 昇順
    return a.lure.slug.localeCompare(b.lure.slug);
  });

  return pool[0] ? { lure: pool[0].lure, variation: pool[0].variation } : undefined;
}

function selectPlugForSlot<T extends AnyLure>(
  availablePlugs: T[],
  slot: PlugSlotDef,
  selectedBrandCount: Map<string, number>
): T | undefined {
  if (availablePlugs.length === 0) return undefined;

  const matched = availablePlugs.filter((l) => slot.match(l));
  const pool = matched.length > 0 ? matched : availablePlugs;

  pool.sort((a, b) => {
    // 1. メーカー分散
    const brandCountA = selectedBrandCount.get(a.brandId) || 0;
    const brandCountB = selectedBrandCount.get(b.brandId) || 0;
    if (brandCountA !== brandCountB) return brandCountA - brandCountB;

    // 2. 購入リンクの有無
    const linkA = hasPurchaseLink(a) ? 1 : 0;
    const linkB = hasPurchaseLink(b) ? 1 : 0;
    if (linkA !== linkB) return linkB - linkA;

    // 3. slug 昇順
    return a.slug.localeCompare(b.slug);
  });

  return pool[0];
}

/**
 * 「スプーン中心の5本」スターターセットを組む。
 * スプーンは自重の違うものを重い順に散らし、メーカーの偏りを防ぎ、購入リンク・slug順で決定論的に選定する。
 */
export function buildSpoonStarterSet<T extends AnyLure>(lures: T[]): StarterSet<T> {
  const allSpoons = lures.filter((l) => l.category === 'spoon');
  const selectedSlugs = new Set<string>();
  const selectedBrandCount = new Map<string, number>();
  const items: StarterItem<T>[] = [];

  for (const slot of SPOON_SLOTS_5) {
    const available = allSpoons.filter((s) => !selectedSlugs.has(s.slug));
    const chosen = selectSpoonForSlot(available, slot, selectedBrandCount);
    if (chosen) {
      selectedSlugs.add(chosen.lure.slug);
      selectedBrandCount.set(
        chosen.lure.brandId,
        (selectedBrandCount.get(chosen.lure.brandId) || 0) + 1
      );
      items.push({
        lure: chosen.lure,
        matchedVariation: chosen.variation,
        targetWeightG: chosen.variation.weightG,
        role: slot.label,
        reason: buildSpoonReason(chosen.lure, chosen.variation.weightG),
      });
    }
  }

  // もし不足している場合、まだ選ばれていないスプーンから補完
  if (items.length < 5) {
    const remainingSpoons = allSpoons.filter((s) => !selectedSlugs.has(s.slug));
    remainingSpoons.sort((a, b) => {
      const linkA = hasPurchaseLink(a) ? 1 : 0;
      const linkB = hasPurchaseLink(b) ? 1 : 0;
      if (linkA !== linkB) return linkB - linkA;
      return a.slug.localeCompare(b.slug);
    });
    for (const spoon of remainingSpoons) {
      if (items.length >= 5) break;
      selectedSlugs.add(spoon.slug);
      const v = spoon.variations[0];
      items.push({
        lure: spoon,
        matchedVariation: v,
        targetWeightG: v?.weightG,
        role: 'スプーンローテーション',
        reason: v ? buildSpoonReason(spoon, v.weightG) : 'スプーンのローテーション向け',
      });
    }
  }

  return {
    id: 'spoon-5',
    title: 'スプーン中心の5本セット',
    description:
      'エリアトラウトの基本となるスプーンを自重別に重い順で揃えたセット。放流直後のアピールから日中の喰わせ・スレ対策まで、この5本で一通りの状況に対応できます。',
    items,
  };
}

/**
 * 「スプーン＋プラグの7本」スターターセットを組む。
 * スプーン4本（自重グラデーション）＋プラグ3本（表層・中層・ボトム各1本）で構成する。
 */
export function buildSpoonPlugStarterSet<T extends AnyLure>(lures: T[]): StarterSet<T> {
  const allSpoons = lures.filter((l) => l.category === 'spoon');
  const allPlugs = lures.filter((l) => l.category !== 'spoon');
  const selectedSlugs = new Set<string>();
  const selectedBrandCount = new Map<string, number>();
  const items: StarterItem<T>[] = [];

  // 1. スプーン4本（重い順）
  for (const slot of SPOON_SLOTS_4) {
    const available = allSpoons.filter((s) => !selectedSlugs.has(s.slug));
    const chosen = selectSpoonForSlot(available, slot, selectedBrandCount);
    if (chosen) {
      selectedSlugs.add(chosen.lure.slug);
      selectedBrandCount.set(
        chosen.lure.brandId,
        (selectedBrandCount.get(chosen.lure.brandId) || 0) + 1
      );
      items.push({
        lure: chosen.lure,
        matchedVariation: chosen.variation,
        targetWeightG: chosen.variation.weightG,
        role: slot.label,
        reason: buildSpoonReason(chosen.lure, chosen.variation.weightG),
      });
    }
  }

  // スプーン不足補完（念のため）
  if (items.length < 4) {
    const remainingSpoons = allSpoons.filter((s) => !selectedSlugs.has(s.slug));
    for (const spoon of remainingSpoons) {
      if (items.length >= 4) break;
      selectedSlugs.add(spoon.slug);
      const v = spoon.variations[0];
      items.push({
        lure: spoon,
        matchedVariation: v,
        targetWeightG: v?.weightG,
        role: 'スプーンローテーション',
        reason: v ? buildSpoonReason(spoon, v.weightG) : 'スプーンのローテーション向け',
      });
    }
  }

  // 2. プラグ3本（表層・中層・ボトム）
  for (const slot of PLUG_SLOTS_3) {
    const available = allPlugs.filter((p) => !selectedSlugs.has(p.slug));
    const chosen = selectPlugForSlot(available, slot, selectedBrandCount);
    if (chosen) {
      selectedSlugs.add(chosen.slug);
      selectedBrandCount.set(chosen.brandId, (selectedBrandCount.get(chosen.brandId) || 0) + 1);
      items.push({
        lure: chosen,
        matchedVariation: chosen.variations[0],
        role: slot.label,
        reason: buildPlugReason(chosen, slot.id),
      });
    }
  }

  // プラグ不足補完（念のため）
  if (items.length < 7) {
    const remainingPlugs = allPlugs.filter((p) => !selectedSlugs.has(p.slug));
    for (const plug of remainingPlugs) {
      if (items.length >= 7) break;
      selectedSlugs.add(plug.slug);
      items.push({
        lure: plug,
        matchedVariation: plug.variations[0],
        role: 'プラグローテーション',
        reason: `${mapCategoryToJapanese(plug.category)}。各レンジ攻略向け`,
      });
    }
  }

  return {
    id: 'spoon-plug-7',
    title: 'スプーン＋プラグの7本セット',
    description:
      '基本のスプーン4本に加えて、表層・中層・底（ボトム）の3つの泳層を直撃できるプラグ3本を組み合わせたセット。スプーンに反応しづらい時間帯でも魚を引き出せます。',
    items,
  };
}

/**
 * 2つのスターターセットをまとめて生成する。
 */
export function buildStarterSets<T extends AnyLure>(lures: T[]): {
  spoonSet: StarterSet<T>;
  spoonPlugSet: StarterSet<T>;
} {
  return {
    spoonSet: buildSpoonStarterSet(lures),
    spoonPlugSet: buildSpoonPlugStarterSet(lures),
  };
}
