import {
  ActionType,
  BodyMaterial,
  BuoyancyType,
  FieldType,
  HookType,
  LipType,
  LureCategory,
  LureColorType,
  PriceRange,
  RetrieveStyle,
  SwimRange,
  TargetFish,
  WeightSystem,
} from './types';

/**
 * テーブルからラベルを取得する共通ヘルパー。
 * テーブルに存在しない値は value をそのまま返す。
 * Object.hasOwn を使用することで prototype 汚染を回避する。
 */
export function labelOf<K extends string>(table: Record<K, string>, value: K): string {
  if (Object.hasOwn(table, value)) {
    return table[value];
  }
  return value;
}

export const CATEGORY_LABELS = {
  spoon: 'スプーン',
  crank: 'クランク',
  minnow: 'ミノー',
  vibration: 'バイブレーション',
  bottom: 'ボトムプラグ',
  topwater: 'トップウォーター',
  other: 'その他プラグ',
} as const satisfies Record<LureCategory, string>;

/** スプーン以外のハードルアー（クランク・ミノー・ボトム系など）をまとめて「プラグ」と呼ぶ */
export const PLUG_CATEGORIES: readonly LureCategory[] = ['crank', 'minnow', 'bottom', 'topwater', 'other'];

export const BUOYANCY_LABELS = {
  floating: 'フローティング (F)',
  suspending: 'サスペンド (SP)',
  'slow-sinking': 'スローシンキング (SS)',
  sinking: 'シンキング (S)',
  'heavy-sinking': 'ヘビーシンキング (HS)',
} as const satisfies Record<BuoyancyType, string>;

export const BUOYANCY_SHORT_CODES = {
  floating: 'F',
  suspending: 'SP',
  'slow-sinking': 'SS',
  sinking: 'S',
  'heavy-sinking': 'HS',
} as const satisfies Record<BuoyancyType, string>;

export const BODY_MATERIAL_LABELS = {
  plastic: 'インジェクション (ABS)',
  balsa: 'バルサ',
  wood: 'ウッド',
  resin: 'レジン・発泡樹脂',
  metal: 'メタル（真鍮・亜鉛など）',
} as const satisfies Record<BodyMaterial, string>;

export const BODY_MATERIAL_SHORT_LABELS = {
  plastic: 'ABS',
  balsa: 'バルサ',
  wood: 'ウッド',
  resin: 'レジン',
  metal: 'メタル',
} as const satisfies Record<BodyMaterial, string>;

export const TARGET_FISH_LABELS = {
  rainbow: 'ニジマス',
  donaldson: '大型ニジマス（ドナルドソン等）',
  brown: 'ブラウントラウト',
  iwana: 'イワナ',
  yamame: 'ヤマメ',
  tiger: 'タイガートラウト',
} as const satisfies Record<TargetFish, string>;

export const ACTION_TYPE_LABELS = {
  wobbling: 'ウォブリング',
  rolling: 'ローリング',
  'wobble-roll': 'ウォブンロール',
  wiggle: 'ウィグリング',
  dart: 'ダート',
  slide: 'スライド',
  vibration: 'バイブレーション',
  irregular: 'イレギュラーアクション',
} as const satisfies Record<ActionType, string>;

export const LIP_TYPE_LABELS = {
  standard: 'スタンダードリップ',
  short: 'ショートリップ',
  long: 'ロングリップ',
  deep: 'ディープリップ',
  lipless: 'リップレス',
} as const satisfies Record<LipType, string>;

export const WEIGHT_SYSTEM_LABELS = {
  fixed: '固定重心',
  moving: '重心移動',
  'tungsten-fixed': '固定タングステン重心',
  'tungsten-moving': 'タングステン重心移動',
} as const satisfies Record<WeightSystem, string>;

export const SWIM_RANGE_LABELS = {
  surface: '表層',
  shallow: '表層直下〜上層',
  mid: '中層',
  deep: '深場（ディープ）',
  bottom: 'ボトム',
} as const satisfies Record<SwimRange, string>;

export const FIELD_TYPE_LABELS = {
  pond: 'ポンド向き',
  stream: 'ストリーム向き',
} as const satisfies Record<FieldType, string>;

export function mapFieldTypeToJapanese(fieldType: FieldType): string {
  return labelOf(FIELD_TYPE_LABELS, fieldType);
}

export const RETRIEVE_STYLE_LABELS = {
  steady: 'ただ巻き',
  'dead-slow': 'デッドスロー',
  twitch: 'トゥイッチ・ジャーク',
  'stop-and-go': 'ストップ&ゴー',
  'lift-fall': 'リフト&フォール',
  'bottom-bump': 'ボトムバンプ・ズル引き',
  drift: 'ドリフト（流れに乗せる）',
} as const satisfies Record<RetrieveStyle, string>;

export const HOOK_TYPE_LABELS = {
  single: 'シングルフック',
  double: 'ダブルフック',
  treble: 'トレブルフック',
  hookless: 'フックレス（別売）',
} as const satisfies Record<HookType, string>;

export const COLOR_TYPE_LABELS = {
  metallic: '金銀メッキ系',
  appeal: '蛍光・派手系',
  natural: 'クリア・パール系',
  dark: '地味系（茶・オリーブ・黒）',
  pellet: 'ペレット系',
  glow: 'グロー',
  other: 'その他',
} as const satisfies Record<LureColorType, string>;

export const PRICE_RANGE_LABELS = {
  entry: 'エントリー',
  mid: 'ミドル',
  high: 'ハイ',
  premium: 'プレミアム',
} as const satisfies Record<PriceRange, string>;

export const DEFAULT_COLOR_DOT_HEX = '#94A3B8';

export const COLOR_TYPE_DOT_HEX = {
  metallic: '#CA8A04',
  appeal: '#EC4899',
  natural: '#7DD3FC',
  dark: '#65532F',
  pellet: '#92400E',
  glow: '#84CC16',
  other: '#94A3B8',
} as const satisfies Record<LureColorType, string>;

export function getColorDotHex(colorType: LureColorType | string): string {
  if (Object.hasOwn(COLOR_TYPE_DOT_HEX, colorType)) {
    return COLOR_TYPE_DOT_HEX[colorType as LureColorType];
  }
  return DEFAULT_COLOR_DOT_HEX;
}
