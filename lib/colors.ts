import type { LureColor, LureColorType } from './types';

/**
 * カラー系統を「よく言われるローテーションの目安」の順に並べたもの。
 * 文はオーナーが直せるよう、ここにまとめて置く（データに無い評価は書かない）。
 */
export interface ColorRotationStep {
  colorType: LureColorType;
  /** その系統を投げる場面の目安（1文） */
  hint: string;
}

export const COLOR_ROTATION_STEPS: readonly ColorRotationStep[] = [
  { colorType: 'appeal', hint: '朝一や放流直後など、まず魚の反応を見たいときに。' },
  { colorType: 'metallic', hint: '晴れて光が強いときや、フラッシングで寄せたいときに。' },
  { colorType: 'natural', hint: '派手な色に反応が落ちてきたら、見切られにくい色へ。' },
  { colorType: 'dark', hint: '魚が色に慣れてきた昼以降や、食い渋りのときに。' },
  { colorType: 'pellet', hint: 'ペレットを撒く釣り場や、放流魚がペレットに慣れているときに。' },
  { colorType: 'glow', hint: '曇りや朝夕の暗い時間、水が濁ったときに。' },
  { colorType: 'other', hint: '上のどれにも当てはまらない色。' },
] as const;

export const COLOR_ROTATION_NOTE =
  'よく言われる目安です。釣り場・天気・その日の魚の反応で変わるので、決まりではありません。';

export interface ColorGroup {
  colorType: LureColorType;
  hint: string;
  colors: LureColor[];
}

/**
 * カラーを系統ごとにまとめ、ローテーションの目安の順に並べる。
 * 色が1つも無い系統は出さない。系統の中はデータの並び（メーカーの並び）のまま。
 */
export function groupColorsByRotation(colors: readonly LureColor[] | undefined): ColorGroup[] {
  if (!colors || colors.length === 0) return [];
  const byType = new Map<LureColorType, LureColor[]>();
  for (const color of colors) {
    const type: LureColorType = COLOR_ROTATION_STEPS.some((s) => s.colorType === color.colorType)
      ? color.colorType
      : 'other';
    const list = byType.get(type) ?? [];
    list.push(color);
    byType.set(type, list);
  }
  return COLOR_ROTATION_STEPS.filter((step) => byType.has(step.colorType)).map((step) => ({
    colorType: step.colorType,
    hint: step.hint,
    colors: byType.get(step.colorType)!,
  }));
}
