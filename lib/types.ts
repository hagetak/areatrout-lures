// lib/types.ts

export type PriceRange = 'entry' | 'mid' | 'high' | 'premium';

export type LureCategory =
  | 'spoon'
  | 'crank'
  | 'minnow'
  | 'vibration'
  | 'bottom'
  | 'topwater'
  | 'other';

export type BuoyancyType =
  | 'floating'
  | 'suspending'
  | 'slow-sinking'
  | 'sinking'
  | 'heavy-sinking';

export type BodyMaterial = 'plastic' | 'balsa' | 'wood' | 'resin' | 'metal';

/** エリア（管理釣り場）で狙う魚種。ヤマメ・イワナ・ブラウン・タイガーは「イロモノ」と呼ばれる */
export type TargetFish = 'rainbow' | 'donaldson' | 'brown' | 'iwana' | 'yamame' | 'tiger';

export type ActionType =
  | 'wobbling'
  | 'rolling'
  | 'wobble-roll'
  | 'wiggle'
  | 'dart'
  | 'slide'
  | 'vibration'
  | 'irregular';

export type LipType = 'standard' | 'short' | 'long' | 'deep' | 'lipless';

export type WeightSystem =
  | 'fixed'
  | 'moving'
  | 'tungsten-fixed'
  | 'tungsten-moving';

/** 主に攻める泳層（レンジ） */
export type SwimRange = 'surface' | 'shallow' | 'mid' | 'deep' | 'bottom';

/** 釣り場の種類（ポンド・ストリーム）。メーカーが明記している場合のみ設定 */
export type FieldType = 'pond' | 'stream';

export type RetrieveStyle =
  | 'steady'
  | 'dead-slow'
  | 'twitch'
  | 'stop-and-go'
  | 'lift-fall'
  | 'bottom-bump'
  | 'drift';

export type HookType = 'single' | 'double' | 'treble' | 'hookless';

export type LureColorType =
  | 'metallic'
  | 'appeal'
  | 'natural'
  | 'dark'
  | 'pellet'
  | 'glow'
  | 'other';

export interface ReferenceSource {
  title: string;
  url: string;
}

export interface Brand {
  id: string;
  name: string;
  nameJa?: string;
  country: string;
  website: string;
  logo?: string;
  logoSourceUrl?: string;
  description: string;
  priceRange: PriceRange;
  materials?: BodyMaterial[];
  tags?: string[];
  slug: string;
  referenceSources?: ReferenceSource[];
  lastUpdatedAt?: string;
}

export interface LureVariation {
  name: string; // 例: "1.6g", "30F", "30SS", "50F"
  lengthMm?: number; // 全長 (mm)。スプーンなどメーカーが全長を公表していない場合は省略
  weightG: number; // 自重 (g)
  buoyancy?: BuoyancyType; // バリエーション固有の浮力（シリーズ内で F/S/HS が混在する場合に指定）
  depthRange?: string; // 潜行レンジ 例: "約0.6m", "0.5〜1.0m"
  hookSize?: string; // 標準フック 例: "#6", "SBL-31 #6"
  ringSize?: string; // 標準スプリットリングサイズ 例: "#1"
  priceJpy?: number; // 参考定価（税込・円）
  releaseDate?: string; // バリエーション固有の発売日 (YYYY-MM-DD または YYYY-MM)
  asin?: string;
  rakutenItemCode?: string;
  officialLink?: string;
  amazonLink?: string;
  rakutenLink?: string;
}

export interface LureColor {
  name: string;
  code?: string;
  colorType: LureColorType;
}

/** 発売から1年以内のルアーへ動的に付与されるタグ（JSONには保存しない） */
export const NEW_RELEASE_TAG = '新作' as const;

/** JSON に静的保存・AIバッチで付与可能なタグ一覧 */
export const STATIC_LURE_TAGS = [
  '定番',
  'トーナメント実績',
  '放流狙い',
  'スレ対策',
  'デッドスロー対応',
  'ボトム攻略',
  '大物狙い',
  'シングルフック標準',
  'コスパ優秀',
  '初心者おすすめ',
] as const;

export type StaticLureTag = (typeof STATIC_LURE_TAGS)[number];

/** UI のクイック絞り込み・バッジ表示で扱う全タグ一覧（動的タグを含む） */
export const LURE_TAGS = [NEW_RELEASE_TAG, ...STATIC_LURE_TAGS] as const;

export type LureTag = (typeof LURE_TAGS)[number];

export interface Lure {
  id: string; // 例: "forest-miu", "valkein-hi-burst"
  brandId: string;
  name: string;
  nameJa?: string;
  category: LureCategory;
  buoyancy: BuoyancyType; // 代表浮力タイプ (F / SP / SS / S / HS)。スプーン・メタルバイブは sinking
  bodyMaterial: BodyMaterial;
  targetFish: TargetFish[];
  actionType?: ActionType[];
  lipType?: LipType;
  weightSystem?: WeightSystem;
  swimRange?: SwimRange[];
  fieldType?: FieldType[]; // 釣り場タイプ（ポンド/ストリーム）。メーカーが明記している場合のみ設定
  retrieveStyle?: RetrieveStyle[];
  hookType?: HookType;
  barbless?: boolean; // 標準フックがバーブレスの場合 true（メーカーが明記している場合のみ）
  releaseDate?: string; // 発売日 (YYYY-MM-DD または YYYY-MM)
  releaseYear?: number; // 発売年 (YYYY。releaseDate が設定されている場合は年と一致)
  referencePriceJpy?: number;
  image?: string;
  imageSourceUrl?: string;
  officialProductUrl?: string;
  slug: string;
  variations: LureVariation[];
  colors?: LureColor[];
  tags?: string[];
  referenceSources?: ReferenceSource[];
  lastUpdatedAt?: string;
}

export type SearchItemType = 'lure' | 'brand';

export interface SearchItem {
  id: string;
  type: SearchItemType;
  title: string;
  titleJa?: string;
  subtitle?: string;
  slug: string;
  url: string;
  image?: string;
  keywords: string[];
}

// --- 詳細ページの本文コンテンツ（data/content/{lures,brands}/<slug>.json） ---
// AI バッチまたは手作業で作成する。プレーンテキストのみを持ち、固定コンポーネントで描画する（HTML / JSX は含めない）。

export interface FaqItem {
  question: string;
  answer: string;
}

export interface BrandFeature {
  title: string;
  detail: string;
}

export interface LurePageContent {
  catchHeadline: string;
  /** 段落は空行（\n\n）区切り */
  overviewParagraph: string;
  swimAndActionReview: string;
  castAndFieldHandling: string;
  sizeAndColorGuide: string;
  suitableFields: string[];
  recommendedFor: string[];
  cautions: string[];
  faqs: FaqItem[];
}

export interface BrandPageContent {
  /** 段落は空行（\n\n）区切り */
  overviewParagraph: string;
  features: BrandFeature[];
  lineupGuide: string;
  reputationSummary: string;
  faqs: FaqItem[];
}
