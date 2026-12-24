/**
 * 記事の自動生成で「本文に書いてよい事実」をデータ（data/lures.json・data/brands.json）から作る（ファクトパック）。
 * AI は数値をここからしか使わない。mousepad.tokyo の lib/articleFacts.ts をルアー用に作り直したもの。
 *
 * ルアーの項目の読み方は、一覧（pnpm run catalog）と同じ lib/catalog.ts の lureLine に任せる。
 * そうすると、データの項目が増えても（渓流とエリアで項目が違っても）この関数は直さずに済む。
 */
import { createHash } from 'node:crypto';
import type { Brand, Lure } from './types';
import type { ArticleBrief } from './articleBrief';
import { brandLine, lureLine } from './catalog';
import { BODY_MATERIAL_LABELS, BUOYANCY_LABELS, CATEGORY_LABELS, labelOf } from './labels';

export interface LureFact {
  slug: string;
  name: string;
  brand: string;
  /** lureLine の「キー: 値」を分けたもの（例: { 種類・浮力・素材: 'スプーン・シンキング・金属', 魚: 'ニジマス' }） */
  fields: Record<string, string>;
}

export interface ComparisonFact {
  item: string;
  a: string;
  b: string;
  same: boolean;
}

export interface FactPack {
  briefSlug: string;
  generatedAt: string;
  dataVersion: string; // data/lures.json の中身のハッシュ先頭8桁
  lures: LureFact[];
  comparisons?: ComparisonFact[]; // versus のとき
  stats?: Record<string, number | string>;
  allowedClaims: string[]; // 本文で言ってよい事実の文
}

/** ルアー一覧の中身から8桁のハッシュを作る（記事の frontmatter に残し、データが変わったか分かるようにする） */
export function computeDataVersion(lures: Lure[]): string {
  return createHash('sha256').update(JSON.stringify(lures)).digest('hex').slice(0, 8);
}

export function displayName(l: Pick<Lure, 'name' | 'nameJa'>): string {
  return l.nameJa && l.nameJa !== l.name ? `${l.name}（${l.nameJa}）` : l.name;
}

/** lureLine（"slug | 名前 | 種類・浮力・素材 | 魚: … | サイズ: … | 2019年 | 6色"）を項目に分ける */
export function splitLureLine(line: string): Record<string, string> {
  const parts = line.split(' | ').map((s) => s.trim());
  const fields: Record<string, string> = {};
  if (parts[2]) fields['種類・浮力・素材'] = parts[2];
  for (const part of parts.slice(3)) {
    const m = /^([^:：]{1,12})[:：]\s*(.+)$/.exec(part);
    if (m) fields[m[1]] = m[2];
    else if (/^\d{4}年$/.test(part)) fields['発売年'] = part;
    else if (/^\d+色$/.test(part)) fields['色数'] = part;
  }
  return fields;
}

const brandNameOf = (brandId: string, brands: Map<string, Brand>) => {
  const b = brands.get(brandId);
  return b ? (b.nameJa && b.nameJa !== b.name ? `${b.name}（${b.nameJa}）` : b.name) : brandId;
};

export function createLureFact(lure: Lure, brands: Map<string, Brand>): LureFact {
  return {
    slug: lure.slug,
    name: displayName(lure),
    brand: brandNameOf(lure.brandId, brands),
    fields: splitLureLine(lureLine(lure, brands.get(lure.brandId))),
  };
}

/** サイズごとの数値（全長・自重・浮力・潜行レンジ・標準フック）を1文ずつ */
export function variationClaims(lure: Lure): string[] {
  const name = displayName(lure);
  return lure.variations.map((v) => {
    const parts = [
      typeof v.lengthMm === 'number' ? `全長 ${v.lengthMm}mm` : '',
      `自重 ${v.weightG}g`,
      v.buoyancy ? labelOf(BUOYANCY_LABELS, v.buoyancy) : '',
      v.depthRange ? `潜行レンジ ${v.depthRange}` : '',
      v.hookSize ? `標準フック ${v.hookSize}` : '',
    ].filter(Boolean);
    return `${name} の ${v.name} は ${parts.join('・')}`;
  });
}

export function createVersusComparisons(a: LureFact, b: LureFact): ComparisonFact[] {
  const keys = [...new Set([...Object.keys(a.fields), ...Object.keys(b.fields)])];
  return keys.map((item) => {
    const va = a.fields[item] ?? '記載なし';
    const vb = b.fields[item] ?? '記載なし';
    return { item, a: va, b: vb, same: va === vb };
  });
}

function countBy<T>(items: T[], key: (x: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of items) {
    const k = key(x);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** 収録全体の件数（「〇件のうち〜」と書くときの根拠） */
export function calculateStats(lures: Lure[], brand?: Brand): Record<string, number | string> {
  const stats: Record<string, number | string> = { 収録ルアー数: lures.length };
  const add = (prefix: string, counts: Record<string, number>) => {
    for (const [k, v] of Object.entries(counts)) stats[`${prefix}:${k}`] = v;
  };
  add('種類', countBy(lures, (l) => labelOf(CATEGORY_LABELS, l.category)));
  add('浮力', countBy(lures, (l) => labelOf(BUOYANCY_LABELS, l.buoyancy)));
  add('素材', countBy(lures, (l) => labelOf(BODY_MATERIAL_LABELS, l.bodyMaterial)));
  if (brand) stats[`${brand.name} のルアー数`] = lures.filter((l) => l.brandId === brand.id).length;
  return stats;
}

export function buildFactPack(
  brief: Pick<ArticleBrief, 'slug' | 'type' | 'lureSlugs' | 'brandSlug'>,
  lures: Lure[],
  brands: Brand[],
  opts: { generatedAt?: string; dataVersion?: string } = {}
): FactPack {
  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const bySlug = new Map(lures.map((l) => [l.slug, l]));
  const targets = brief.lureSlugs.map((s) => bySlug.get(s)).filter((l): l is Lure => Boolean(l));
  const facts = targets.map((l) => createLureFact(l, brandMap));
  const brand = brief.brandSlug ? brands.find((b) => b.slug === brief.brandSlug) : undefined;

  const claims: string[] = [];
  for (const [i, f] of facts.entries()) {
    claims.push(`${f.name} はメーカー ${f.brand} のルアー（/lures/${f.slug}/）`);
    for (const [k, v] of Object.entries(f.fields)) claims.push(`${f.name} の${k}: ${v}`);
    claims.push(...variationClaims(targets[i]));
  }
  let comparisons: ComparisonFact[] | undefined;
  if (brief.type === 'versus' && facts.length >= 2) {
    comparisons = createVersusComparisons(facts[0], facts[1]);
    for (const c of comparisons) {
      claims.push(
        c.same
          ? `${c.item}は ${facts[0].name} と ${facts[1].name} で同じ（${c.a}）`
          : `${c.item}は ${facts[0].name} が「${c.a}」、${facts[1].name} が「${c.b}」`
      );
    }
  }
  if (brand) {
    const count = lures.filter((l) => l.brandId === brand.id).length;
    claims.push(`メーカー ${brand.name}: ${brandLine(brand, count).split(' | ').slice(1).join(' / ')}`);
  }
  const stats = calculateStats(lures, brand);
  claims.push(`このサイトの収録ルアー数は ${lures.length} 件`);

  return {
    briefSlug: brief.slug,
    generatedAt: opts.generatedAt ?? new Date().toISOString(),
    dataVersion: opts.dataVersion ?? computeDataVersion(lures),
    lures: facts,
    ...(comparisons ? { comparisons } : {}),
    stats,
    allowedClaims: claims,
  };
}
