import glossaryData from '../data/glossary.json';
import { SITE_URL } from './utils';

export interface GlossaryItem {
  slug: string;
  term: string;
  reading: string;
  short: string;
  body: string;
  related: string[];
}

export type KanaRow = 'あ行' | 'か行' | 'さ行' | 'た行' | 'な行' | 'は行' | 'ま行' | 'や行' | 'ら行' | 'わ行';

export interface GlossaryGroup {
  row: KanaRow;
  id: string;
  items: GlossaryItem[];
}

const rawGlossary: readonly GlossaryItem[] = glossaryData as GlossaryItem[];

/**
 * 読み（ひらがな）を基準に50音順でソートする比較関数
 */
export function compareGlossaryReading(a: GlossaryItem, b: GlossaryItem): number {
  return a.reading.localeCompare(b.reading, 'ja');
}

/**
 * 用語の全件を50音順（reading 基準）で返す。
 */
export function getAllGlossaryItems(): GlossaryItem[] {
  return [...rawGlossary].sort(compareGlossaryReading);
}

/**
 * slug を指定して1語を取得する。見つからない場合は undefined を返す。
 */
export function getGlossaryItem(slug: string): GlossaryItem | undefined {
  return rawGlossary.find((item) => item.slug === slug);
}

/**
 * ひらがなの先頭文字から50音の「行」を判定する。
 */
export function getKanaRow(reading: string): KanaRow {
  const firstChar = reading.charAt(0);
  if (/[あ-おぁ-ぉ]/.test(firstChar)) return 'あ行';
  if (/[か-こが-ご]/.test(firstChar)) return 'か行';
  if (/[さ-そざ-ぞ]/.test(firstChar)) return 'さ行';
  if (/[た-とだ-どっ]/.test(firstChar)) return 'た行';
  if (/[な-の]/.test(firstChar)) return 'な行';
  if (/[は-ほば-ぼぱ-ぽ]/.test(firstChar)) return 'は行';
  if (/[ま-も]/.test(firstChar)) return 'ま行';
  if (/[や-よゃ-ょ]/.test(firstChar)) return 'や行';
  if (/[ら-ろ]/.test(firstChar)) return 'ら行';
  if (/[わ-ん]/.test(firstChar)) return 'わ行';
  return 'あ行';
}

const KANA_ROW_ID_MAP: Record<KanaRow, string> = {
  あ行: 'row-a',
  か行: 'row-ka',
  さ行: 'row-sa',
  た行: 'row-ta',
  な行: 'row-na',
  は行: 'row-ha',
  ま行: 'row-ma',
  や行: 'row-ya',
  ら行: 'row-ra',
  わ行: 'row-wa',
};

const KANA_ROWS: readonly KanaRow[] = [
  'あ行',
  'か行',
  'さ行',
  'た行',
  'な行',
  'は行',
  'ま行',
  'や行',
  'ら行',
  'わ行',
];

/**
 * 用語リストを50音の行ごとにグループ化して返す（空の行は除外）。
 */
export function groupGlossaryItemsByKana(items: readonly GlossaryItem[]): GlossaryGroup[] {
  const rowMap = new Map<KanaRow, GlossaryItem[]>();
  for (const row of KANA_ROWS) {
    rowMap.set(row, []);
  }

  const sorted = [...items].sort(compareGlossaryReading);
  for (const item of sorted) {
    const row = getKanaRow(item.reading);
    rowMap.get(row)?.push(item);
  }

  const groups: GlossaryGroup[] = [];
  for (const row of KANA_ROWS) {
    const rowItems = rowMap.get(row) ?? [];
    if (rowItems.length > 0) {
      groups.push({
        row,
        id: KANA_ROW_ID_MAP[row],
        items: rowItems,
      });
    }
  }

  return groups;
}

/**
 * Schema.org の DefinedTermSet 構造化データを生成する。
 */
export function buildGlossaryJsonLd(items: readonly GlossaryItem[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    '@id': `${SITE_URL}/glossary/#defined-term-set`,
    name: 'エリアトラウト用語集',
    description:
      'エリアトラウト（管理釣り場）のルアー図鑑に出てくる基本用語集。ルアーの種類、アクション、泳層（レンジ）、釣り方、カラー、フックなどの専門用語の意味を解説します。',
    url: `${SITE_URL}/glossary/`,
    hasDefinedTerm: items.map((item) => ({
      '@type': 'DefinedTerm',
      '@id': `${SITE_URL}/glossary/#${item.slug}`,
      termCode: item.slug,
      name: item.term,
      description: item.short,
      url: `${SITE_URL}/glossary/#${item.slug}`,
      inDefinedTermSet: `${SITE_URL}/glossary/`,
    })),
  };
}
