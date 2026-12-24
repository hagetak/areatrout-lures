import type { LureListItem, LureListVariation } from './listData';
import {
  formatLengthRange,
  formatWeightRange,
  getVariationBuoyancy,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
  mapSwimRangeToJapanese,
} from './utils';

export interface CardSpec {
  label: string;
  value: string;
}

/**
 * 一覧のカードで目立たせるスペック（最大4つ）。
 * スプーンは重さの展開が選ぶ決め手なので重さを先に、プラグ（クランク・ミノー・バイブなど）は全長・重さ・泳層を出す。
 */
export function getCardSpecs(lure: LureListItem, variations: readonly LureListVariation[]): CardSpec[] {
  const vs = variations.length > 0 ? variations : lure.variations;
  const buoyancy = Array.from(new Set(vs.map((v) => mapBuoyancyToShortCode(getVariationBuoyancy(lure, v))))).join(' / ');
  const weight = formatWeightRange([...vs]);
  if (lure.category === 'spoon') {
    return [
      { label: '重さ', value: weight },
      { label: '展開', value: `${vs.length}サイズ` },
      { label: '種類', value: mapCategoryToJapanese(lure.category) },
      ...(buoyancy ? [{ label: '浮力', value: buoyancy }] : []),
    ];
  }
  const length = formatLengthRange([...vs]);
  const swim = (lure.swimRange ?? []).map(mapSwimRangeToJapanese).join('・');
  return [
    ...(length !== '-' ? [{ label: '全長', value: length }] : []),
    { label: '重さ', value: weight },
    { label: '泳層', value: swim || '-' },
    { label: '浮力', value: buoyancy || '-' },
  ].slice(0, 4);
}
