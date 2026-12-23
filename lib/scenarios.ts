import type { LureCategory, RetrieveStyle, SwimRange } from './types';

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
