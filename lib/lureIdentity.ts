import type { Brand, Lure } from './types';

// ルアーの名寄せ（同一シリーズの判定）。
// AI が返す slug・名前の揺れ（サイズ枝番、ブランド名の重複、表記ゆれ）で、
// 同じシリーズが別ルアーとして登録されるのを防ぐ。バッチとテストの両方で使う。

/** 比較用に正規化する（全角→半角、小文字化、英数字とかな・漢字以外を除去）。 */
export function normalizeIdentityKey(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9぀-ヿ一-鿿]/g, '');
}

// 末尾のサイズ・タイプ枝番（例: 50S, 42ES, 40DD, 52F, 70, 50HS）
const SIZE_SUFFIX = /(?:\d{2,3}(?:s|f|sp|ss|hs|es|dd|md|fs|ls|sr|mr|shs)?)+$/;
// シリーズ名の末尾に付いたり付かなかったりする一般名詞
const GENERIC_SUFFIX = /(?:minnow|ミノー)$/;

/** サイズ枝番と末尾の「ミノー」を除いた、シリーズ単位のキー。 */
export function seriesKey(normalized: string): string {
  let key = normalized;
  for (let i = 0; i < 3; i++) {
    const next = key.replace(SIZE_SUFFIX, '').replace(GENERIC_SUFFIX, '');
    if (next === key) break;
    key = next;
  }
  // 削りすぎて空になる場合（例: "X-55" → "x" は残る、"55" → ""）は元に戻す
  return key || normalized;
}

function brandPrefixes(brand: Pick<Brand, 'id' | 'name' | 'nameJa'> | undefined, brandId: string): string[] {
  const values = [brandId, brand?.id, brand?.name, brand?.nameJa]
    .filter((v): v is string => Boolean(v))
    .map(normalizeIdentityKey)
    .filter(Boolean);
  // 長いものから外す（"anglo-and-company" が "anglo" より先）
  return Array.from(new Set(values)).sort((a, b) => b.length - a.length);
}

function stripBrandPrefix(key: string, prefixes: string[]): string {
  for (const p of prefixes) {
    if (key.startsWith(p) && key.length > p.length) return key.slice(p.length);
  }
  return key;
}

// 公式 URL は判定に使わない（AI がメーカートップや別製品の URL を返すことがあるため）。
export type LureIdentityInput = Pick<Lure, 'brandId' | 'name'> & Partial<Pick<Lure, 'slug' | 'nameJa'>>;

/** 同一シリーズ判定に使うキーの集合（同じブランド内で比較する）。 */
export function lureIdentityKeys(lure: LureIdentityInput, brand?: Pick<Brand, 'id' | 'name' | 'nameJa'>): string[] {
  const prefixes = brandPrefixes(brand, lure.brandId);
  const keys = new Set<string>();
  const add = (raw: string | undefined, tag: string) => {
    if (!raw) return;
    const stripped = stripBrandPrefix(normalizeIdentityKey(raw), prefixes);
    if (stripped) keys.add(`${tag}:${seriesKey(stripped)}`);
  };
  // 英名と slug は同じ空間（英数字）で比較する
  add(lure.name, 'en');
  add(lure.slug, 'en');
  add(lure.nameJa, 'ja');
  return Array.from(keys);
}

/** 既存のルアーの中から、同一シリーズとみなせるものを探す。 */
export function findSameSeriesLure<T extends LureIdentityInput>(
  candidate: LureIdentityInput,
  lures: T[],
  brands: Pick<Brand, 'id' | 'name' | 'nameJa'>[]
): T | undefined {
  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const candidateKeys = new Set(lureIdentityKeys(candidate, brandMap.get(candidate.brandId)));
  return lures.find(
    (l) =>
      l.brandId === candidate.brandId &&
      (l.slug === candidate.slug ||
        lureIdentityKeys(l, brandMap.get(l.brandId)).some((k) => candidateKeys.has(k)))
  );
}

/**
 * 「メーカー名 シリーズ名」の文字列（Discover の候補）から、既存のルアーと同一シリーズかを判定する。
 * どのメーカーにも一致しない場合は undefined。
 */
export function findSameSeriesLureByQuery<T extends LureIdentityInput>(
  query: string,
  lures: T[],
  brands: Pick<Brand, 'id' | 'name' | 'nameJa'>[]
): T | undefined {
  const q = normalizeIdentityKey(query);
  for (const brand of brands) {
    const prefixes = brandPrefixes(brand, brand.id);
    const matched = prefixes.find((p) => q.startsWith(p) && q.length > p.length);
    if (!matched) continue;
    const rest = q.slice(matched.length);
    const found = findSameSeriesLure({ brandId: brand.id, name: rest, nameJa: rest }, lures, brands);
    if (found) return found;
  }
  return undefined;
}

/** カタログ内の重複（同一シリーズとみなせる組）を列挙する。テスト用。 */
export function findDuplicateLures(
  lures: Lure[],
  brands: Pick<Brand, 'id' | 'name' | 'nameJa'>[]
): [string, string][] {
  const pairs: [string, string][] = [];
  lures.forEach((lure, i) => {
    const dup = findSameSeriesLure(lure, lures.slice(0, i), brands);
    if (dup) pairs.push([dup.slug, lure.slug]);
  });
  return pairs;
}
