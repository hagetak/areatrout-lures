import { SearchItem } from './types';

// In-memory cache for normalized search strings to avoid repeated regex runs
const textNormalizeCache = new Map<string, string>();
const MAX_CACHE_SIZE = 2000;

/**
 * Normalizes text for search:
 * - Converts full-width alphanumeric to half-width
 * - Converts hiragana to katakana for phonetic matching
 * - Converts to lower case
 * - Trims and normalizes whitespace
 */
export function normalizeSearchText(text: string): string {
  if (!text) return '';
  const cached = textNormalizeCache.get(text);
  if (cached !== undefined) return cached;

  const result = text
    // Full-width alphanumerics to half-width
    .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A\uFF10-\uFF19]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    // Full-width hyphens, dashes, and minus signs to half-width hyphen
    .replace(/[\uFF0D\u2010-\u2015\u2212]/g, '-')
    // Full-width space to half-width space
    .replace(/\u3000/g, ' ')
    // Hiragana to Katakana
    .replace(/[\u3041-\u3096]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) + 0x60)
    )
    // Lowercase
    .toLowerCase()
    .trim();

  if (textNormalizeCache.size >= MAX_CACHE_SIZE) {
    textNormalizeCache.clear();
  }
  textNormalizeCache.set(text, result);

  return result;
}

interface NormalizedItemData {
  normTitle: string;
  normTitleJa: string;
  normSlug: string;
  titleWords: string[];
  allNormalizedKeywords: string[];
}

const itemCache = new WeakMap<SearchItem, NormalizedItemData>();

function getNormalizedItemData(item: SearchItem): NormalizedItemData {
  let data = itemCache.get(item);
  if (!data) {
    const normTitle = normalizeSearchText(item.title);
    const normTitleJa = normalizeSearchText(item.titleJa || '');
    const normSlug = normalizeSearchText(item.slug);
    const titleWords = normTitle.split(/[\s\-_]+/);
    const allNormalizedKeywords = item.keywords.map(normalizeSearchText);
    allNormalizedKeywords.push(normTitle, normTitleJa, normSlug);

    data = {
      normTitle,
      normTitleJa,
      normSlug,
      titleWords,
      allNormalizedKeywords,
    };
    itemCache.set(item, data);
  }
  return data;
}

/**
 * Calculates a match score for a SearchItem against a query.
 * Higher score means more relevant. Returns 0 if not matched.
 */
export function calculateMatchScore(
  item: SearchItem,
  rawQuery: string,
  normalizedQuery: string,
  queryTokens: string[]
): number {
  if (!normalizedQuery) return 0;

  const { normTitle, normTitleJa, normSlug, titleWords, allNormalizedKeywords } =
    getNormalizedItemData(item);

  // Exact match (highest priority)
  if (normTitle === normalizedQuery) return 1000;
  if (normTitleJa === normalizedQuery) return 950;
  if (normSlug === normalizedQuery) return 900;

  // Prefix match
  if (normTitle.startsWith(normalizedQuery)) return 600;
  if (normTitleJa.startsWith(normalizedQuery)) return 550;
  if (normSlug.startsWith(normalizedQuery)) return 500;

  // Word boundary match (e.g. "Zero" matching "NINJA FX ZERO")
  for (let i = 0; i < titleWords.length; i++) {
    const w = titleWords[i];
    if (w === normalizedQuery) return 400;
    if (w.startsWith(normalizedQuery)) return 350;
  }

  // Multi-token matching (all tokens must match at least one keyword/field)
  for (let t = 0; t < queryTokens.length; t++) {
    const token = queryTokens[t];
    let matched = false;
    for (let k = 0; k < allNormalizedKeywords.length; k++) {
      if (allNormalizedKeywords[k].includes(token)) {
        matched = true;
        break;
      }
    }
    if (!matched) {
      return 0;
    }
  }

  // Base score for substring matches
  let score = 100;

  if (normTitle.includes(normalizedQuery)) {
    score += 80;
  }
  if (normTitleJa.includes(normalizedQuery)) {
    score += 70;
  }
  if (normSlug.includes(normalizedQuery)) {
    score += 50;
  }

  // Brand items get a slight boost when user query matches the brand name
  if (item.type === 'brand') {
    score += 10;
  }

  return score;
}

/**
 * Searches and returns up to `limit` relevant items for autocomplete.
 */
export function searchItems(
  items: SearchItem[],
  query: string,
  limit: number = 5
): SearchItem[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const normalizedQuery = normalizeSearchText(trimmed);
  const queryTokens = normalizedQuery
    .split(/[\s\-_]+/)
    .filter((t) => t.length > 0);

  if (queryTokens.length === 0) {
    return [];
  }

  const scoredItems: { item: SearchItem; score: number }[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const score = calculateMatchScore(
      item,
      trimmed,
      normalizedQuery,
      queryTokens
    );
    if (score > 0) {
      scoredItems.push({ item, score });
    }
  }

  // Sort primarily by score (descending), secondarily by title length (ascending for more direct matches)
  scoredItems.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.item.title.length - b.item.title.length;
  });

  return scoredItems.slice(0, limit).map((entry) => entry.item);
}
