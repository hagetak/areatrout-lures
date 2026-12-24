import type { Brand, Lure, LureColorType, LureVariation } from './types';
import { resolveAmazonUrl, resolveRakutenUrl } from './affiliate';
import { getOwnerEntry, toOwnerBadges, type OwnerBadges } from './owner';

// 一覧・比較ツールなど Client Component に渡すルアーデータ。
// Client Component の props は全件分が HTML に埋め込まれるため、表示・絞り込みに使う項目だけを渡す。
// 項目を足すときは、一覧系（LureCard / LureVisual / ComparisonTable / useLureFilter と lib/utils の関数）で
// 実際に参照しているかを確認すること。

export type LureListVariation = Pick<
  LureVariation,
  | 'name'
  | 'lengthMm'
  | 'weightG'
  | 'buoyancy'
  | 'depthRange'
  | 'hookSize'
  | 'releaseDate'
  | 'asin'
  | 'officialLink'
  | 'amazonLink'
  | 'rakutenLink'
>;

export type LureListItem = Pick<
  Lure,
  | 'id'
  | 'brandId'
  | 'name'
  | 'nameJa'
  | 'slug'
  | 'category'
  | 'buoyancy'
  | 'bodyMaterial'
  | 'targetFish'
  | 'fieldType'
  | 'lipType'
  | 'swimRange'
  | 'hookType'
  | 'barbless'
  | 'retrieveStyle'
  | 'releaseDate'
  | 'releaseYear'
  | 'image'
  | 'imageSourceUrl'
  | 'officialProductUrl'
  | 'tags'
> & {
  variations: LureListVariation[];
  /** カラーの系統（重複なし）。色名の一覧は重いので一覧には渡さず、絞り込み用に系統だけ渡す */
  colorTypes?: LureColorType[];
  /** 管理人所持・御用達のバッジ（data/owner.json にあるときだけ） */
  owner?: OwnerBadges;
};

// description は絞り込みのメーカー選択肢のツールチップで使う
export type BrandListItem = Pick<Brand, 'id' | 'name' | 'nameJa' | 'slug' | 'priceRange' | 'description'>;

function toListVariation(lure: Lure, v: LureVariation, brandName: string): LureListVariation {
  const lureName = lure.nameJa || lure.name;
  // 購入リンクは、カードが自動で組み立てる検索 URL と同じなら省く（大半がこれで、HTML が重くなる原因）
  const base = { ...v, amazonLink: undefined, rakutenLink: undefined };
  const amazonLink =
    v.amazonLink && v.amazonLink !== resolveAmazonUrl(base, brandName, lureName, '') ? v.amazonLink : undefined;
  const rakutenLink =
    v.rakutenLink && v.rakutenLink !== resolveRakutenUrl(base, brandName, lureName) ? v.rakutenLink : undefined;
  const officialLink = v.officialLink && v.officialLink !== lure.officialProductUrl ? v.officialLink : undefined;

  const item: LureListVariation = { name: v.name, weightG: v.weightG };
  if (v.lengthMm !== undefined) item.lengthMm = v.lengthMm;
  if (v.buoyancy) item.buoyancy = v.buoyancy;
  if (v.depthRange) item.depthRange = v.depthRange;
  if (v.hookSize) item.hookSize = v.hookSize;
  if (v.releaseDate) item.releaseDate = v.releaseDate;
  if (v.asin) item.asin = v.asin;
  if (officialLink) item.officialLink = officialLink;
  if (amazonLink) item.amazonLink = amazonLink;
  if (rakutenLink) item.rakutenLink = rakutenLink;
  return item;
}

/**
 * 一覧用にルアーの項目を絞る。
 * brandName は、そのルアーを表示するカードに渡すメーカー名と同じものを渡す（購入リンクの省略判定に使う）。
 */
export function toLureListItem(lure: Lure, brandName: string): LureListItem {
  const item: LureListItem = {
    id: lure.id,
    brandId: lure.brandId,
    name: lure.name,
    slug: lure.slug,
    category: lure.category,
    buoyancy: lure.buoyancy,
    bodyMaterial: lure.bodyMaterial,
    targetFish: lure.targetFish,
    variations: lure.variations.map((v) => toListVariation(lure, v, brandName)),
  };
  if (lure.nameJa) item.nameJa = lure.nameJa;
  if (lure.fieldType && lure.fieldType.length > 0) item.fieldType = lure.fieldType;
  if (lure.lipType) item.lipType = lure.lipType;
  if (lure.swimRange) item.swimRange = lure.swimRange;
  if (lure.hookType) item.hookType = lure.hookType;
  if (lure.barbless !== undefined) item.barbless = lure.barbless;
  if (lure.retrieveStyle) item.retrieveStyle = lure.retrieveStyle;
  if (lure.releaseDate) item.releaseDate = lure.releaseDate;
  if (lure.releaseYear) item.releaseYear = lure.releaseYear;
  if (lure.image) item.image = lure.image;
  if (lure.imageSourceUrl) item.imageSourceUrl = lure.imageSourceUrl;
  if (lure.officialProductUrl) item.officialProductUrl = lure.officialProductUrl;
  const tags = lure.tags ? [...lure.tags] : [];
  if (lure.barbless && !tags.includes('シングルバーブレス標準')) {
    tags.push('シングルバーブレス標準');
  } else if (!lure.hookType && !tags.includes('標準フック不明')) {
    tags.push('標準フック不明');
  }
  if (tags.length > 0) item.tags = tags;
  if (lure.colors?.length) item.colorTypes = Array.from(new Set(lure.colors.map((c) => c.colorType)));
  const owner = toOwnerBadges(getOwnerEntry(lure.slug));
  if (owner) item.owner = owner;
  return item;
}

/** 一覧のカードと同じく brand.name をメーカー名として使い、全ルアーを一覧用に変換する。 */
export function toLureListItems(lures: Lure[], brands: Pick<Brand, 'id' | 'name'>[]): LureListItem[] {
  const brandNames = new Map(brands.map((b) => [b.id, b.name]));
  return lures.map((lure) => toLureListItem(lure, brandNames.get(lure.brandId) || lure.brandId));
}

export function toBrandListItem(brand: Brand): BrandListItem {
  const item: BrandListItem = {
    id: brand.id,
    name: brand.name,
    slug: brand.slug,
    priceRange: brand.priceRange,
    description: brand.description,
  };
  if (brand.nameJa) item.nameJa = brand.nameJa;
  return item;
}
