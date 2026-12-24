import { normalizeSearchText } from './search';
import searchAliasesData from '../data/search_aliases.json';

interface SearchAliasesSchema {
  brands?: Record<string, string[]>;
  lures?: Record<string, string[]>;
}

const aliases: SearchAliasesSchema = searchAliasesData;

/**
 * 検索比較用のルーズなキーを生成する。
 * normalizeSearchText の結果から：
 * - ギリシャ文字 α β γ δ を アルファ・ベータ・ガンマ・デルタ に置き換える
 * - スペース・中黒（・･）・アポストロフィ（' ’ ‘ ` ′）・ピリオド（. ．）・ハイフン（-）を取り除く
 */
export function toLooseSearchKey(text: string): string {
  if (!text) {
    return '';
  }

  const normalized = normalizeSearchText(text);

  // ギリシャ文字のカタカナ読み置き換え (小文字・大文字対応)
  const greekReplaced = normalized
    .replace(/[αΑ]/g, 'アルファ')
    .replace(/[βΒ]/g, 'ベータ')
    .replace(/[γΓ]/g, 'ガンマ')
    .replace(/[δΔ]/g, 'デルタ');

  // スペース、中黒、アポストロフィ類、ピリオド、ハイフン（全角・半角）を除去
  return greekReplaced.replace(/[\s\u30FB\uFF65'’‘`′.\uFF0E\-]+/g, '');
}

/**
 * ブランドIDに対応する別名（カタカナ表記など）のリストを返す。
 */
export function getBrandAliases(brandId: string): string[] {
  if (!brandId || !aliases.brands) {
    return [];
  }
  return aliases.brands[brandId] || [];
}

/**
 * ルアースラッグに対応する別名（別の呼び方など）のリストを返す。
 */
export function getLureAliases(slug: string): string[] {
  if (!slug || !aliases.lures) {
    return [];
  }
  return aliases.lures[slug] || [];
}
