import type { Brand, Lure, LureVariation } from './types';
import { buildLureSearchQuery } from './affiliate';
import {
  ACTION_TYPE_LABELS,
  BODY_MATERIAL_LABELS,
  BUOYANCY_LABELS,
  BUOYANCY_SHORT_CODES,
  CATEGORY_LABELS,
  HOOK_TYPE_LABELS,
  LIP_TYPE_LABELS,
  PRICE_RANGE_LABELS,
  RETRIEVE_STYLE_LABELS,
  SWIM_RANGE_LABELS,
  TARGET_FISH_LABELS,
  WEIGHT_SYSTEM_LABELS,
  labelOf,
} from './labels';

/**
 * AI エージェント向けのルアー・メーカーカタログ。
 *
 * data/lures.json（約 85 万文字）を丸ごと読ませると、以降のやり取りで毎回それを送り直すことになり、
 * トークンの上限に当たりやすい。そこで「全件の一覧（1 件 1 行）」と「1 件の詳細（JSON 全体＋本文のパス）」に分ける。
 * 一覧には選ぶのに必要な項目（名前・種類・浮力・素材・対象魚・アクション・泳層・全サイズ・発売年・タグ）を
 * 省略せずに載せるので、一覧だけ見ても選び漏れは出ない。詳細は JSON をそのまま出すので、情報は欠けない。
 */

function labels<K extends string>(table: Record<K, string>, values: K[] | undefined): string {
  return (values ?? []).map((v) => labelOf(table, v)).join('・');
}

function variationText(v: LureVariation): string {
  const buoyancy = v.buoyancy ? ` ${labelOf(BUOYANCY_SHORT_CODES, v.buoyancy)}` : '';
  const length = v.lengthMm !== undefined ? ` ${v.lengthMm}mm` : '';
  // スプーンの「1.6g」のように名前が自重そのものなら重ねて書かない
  const weight = v.name === `${v.weightG}g` ? '' : ` ${v.weightG}g`;
  return `${v.name}${length}${weight}${buoyancy}`;
}

function nameWithJa(name: string, nameJa?: string): string {
  return nameJa && nameJa !== name ? `${name}（${nameJa}）` : name;
}

export function lureLine(l: Lure, brand: Brand | undefined): string {
  const spec = [
    labelOf(CATEGORY_LABELS, l.category),
    labelOf(BUOYANCY_LABELS, l.buoyancy),
    labelOf(BODY_MATERIAL_LABELS, l.bodyMaterial),
  ].join('・');
  const details = [
    labels(ACTION_TYPE_LABELS, l.actionType),
    l.lipType ? labelOf(LIP_TYPE_LABELS, l.lipType) : '',
    l.weightSystem ? labelOf(WEIGHT_SYSTEM_LABELS, l.weightSystem) : '',
    l.hookType ? `${labelOf(HOOK_TYPE_LABELS, l.hookType)}${l.barbless ? '（バーブレス）' : ''}` : '',
  ]
    .filter(Boolean)
    .join('・');
  const parts = [
    l.slug,
    nameWithJa(buildLureSearchQuery(brand?.name ?? l.brandId, l.name), l.nameJa),
    spec,
    `魚: ${labels(TARGET_FISH_LABELS, l.targetFish)}`,
    details ? `仕様: ${details}` : '',
    l.swimRange?.length ? `泳層: ${labels(SWIM_RANGE_LABELS, l.swimRange)}` : '',
    l.retrieveStyle?.length ? `操作: ${labels(RETRIEVE_STYLE_LABELS, l.retrieveStyle)}` : '',
    `サイズ: ${l.variations.map(variationText).join(', ')}`,
    l.releaseYear ? `${l.releaseYear}年` : '',
    l.colors?.length ? `${l.colors.length}色` : '',
    l.tags?.length ? `タグ: ${l.tags.join('・')}` : '',
  ];
  return parts.filter(Boolean).join(' | ');
}

export function brandLine(b: Brand, lureCount: number): string {
  const parts = [
    b.slug,
    nameWithJa(b.name, b.nameJa),
    b.country,
    `価格帯: ${labelOf(PRICE_RANGE_LABELS, b.priceRange)}`,
    `ルアー ${lureCount} 件`,
    b.tags?.length ? `タグ: ${b.tags.join('・')}` : '',
  ];
  return parts.filter(Boolean).join(' | ');
}

function countByBrand(lures: Lure[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const l of lures) counts.set(l.brandId, (counts.get(l.brandId) ?? 0) + 1);
  return counts;
}

export function formatLureList(lures: Lure[], brands: Brand[]): string {
  const byId = new Map(brands.map((b) => [b.id, b]));
  return [
    `# ルアー一覧（全 ${lures.length} 件）`,
    '# slug | メーカー ルアー名 | 種類・浮力・素材 | 魚 | 仕様 | 泳層 | 操作 | サイズ（名前 全長 自重 浮力。全長は公表分のみ） | 発売年 | 色数 | タグ',
    ...lures.map((l) => lureLine(l, byId.get(l.brandId))),
  ].join('\n');
}

export function formatBrandList(brands: Brand[], lures: Lure[]): string {
  const counts = countByBrand(lures);
  return [
    `# メーカー一覧（全 ${brands.length} 社）`,
    '# slug | 名前 | 国 | 価格帯 | ルアー数 | タグ',
    ...brands.map((b) => brandLine(b, counts.get(b.id) ?? 0)),
  ].join('\n');
}

/** slug・id の完全一致を優先し、無ければ slug・名前（日本語名を含む）の部分一致を返す */
export function findLures(query: string, lures: Lure[], brands: Brand[]): Lure[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const exact = lures.filter((l) => l.slug === q || l.id === q);
  if (exact.length) return exact;
  const byId = new Map(brands.map((b) => [b.id, b]));
  return lures.filter((l) =>
    [l.slug, l.name, l.nameJa ?? '', `${byId.get(l.brandId)?.name ?? ''} ${l.name}`].some((s) =>
      s.toLowerCase().includes(q)
    )
  );
}

export function findBrands(query: string, brands: Brand[]): Brand[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const exact = brands.filter((b) => b.slug === q || b.id === q);
  if (exact.length) return exact;
  return brands.filter((b) => [b.slug, b.name, b.nameJa ?? ''].some((s) => s.toLowerCase().includes(q)));
}

export function formatLureDetail(l: Lure, brand: Brand | undefined): string {
  return [
    `# ルアー: ${lureLine(l, brand)}`,
    `# 本文: data/content/lures/${l.slug}.json`,
    `# ページ: /lures/${l.slug}/`,
    `# メーカー: ${brand ? `${brand.slug}（詳細は brand ${brand.slug}）` : l.brandId}`,
    '# data/lures.json の該当エントリ（全項目）:',
    JSON.stringify(l, null, 2),
  ].join('\n');
}

export function formatBrandDetail(b: Brand, lures: Lure[]): string {
  const own = lures.filter((l) => l.brandId === b.id);
  return [
    `# メーカー: ${brandLine(b, own.length)}`,
    `# 本文: data/content/brands/${b.slug}.json`,
    `# ページ: /brands/${b.slug}/`,
    '# data/brands.json の該当エントリ（全項目）:',
    JSON.stringify(b, null, 2),
    `# このメーカーのルアー（${own.length} 件）:`,
    ...own.map((l) => lureLine(l, b)),
  ].join('\n');
}

/** 一覧の行（ルアー・メーカー）から、すべての語を含む行を返す。語は大文字・小文字を区別しない */
export function searchCatalog(words: string[], lures: Lure[], brands: Brand[]): string[] {
  const terms = words.map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!terms.length) return [];
  const byId = new Map(brands.map((b) => [b.id, b]));
  const counts = countByBrand(lures);
  const lines = [
    ...lures.map((l) => `ルアー | ${lureLine(l, byId.get(l.brandId))}`),
    ...brands.map((b) => `メーカー | ${brandLine(b, counts.get(b.id) ?? 0)}`),
  ];
  return lines.filter((line) => {
    const l = line.toLowerCase();
    return terms.every((t) => l.includes(t));
  });
}
