import * as fs from 'fs';
import * as path from 'path';
import type { Brand, Lure, LureVariation } from '../lib/types';
import {
  AMAZON_ASSOCIATE_TAG,
  buildLureSearchQuery,
  withAmazonTag,
} from '../lib/affiliate';
import { SITE_URL } from '../lib/utils';

const BRANDS_JSON = path.resolve('data/brands.json');
const LURES_JSON = path.resolve('data/lures.json');

const RAKUTEN_SEARCH_ENDPOINT = 'https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701';
const RAKUTEN_APP_ID = (process.env.RAKUTEN_APP_ID || '').trim();
const RAKUTEN_ACCESS_KEY = (process.env.RAKUTEN_ACCESS_KEY || '').trim();
const RAKUTEN_AFFILIATE_ID = (process.env.RAKUTEN_AFFILIATE_ID || '').trim();
const RAKUTEN_REFERER = (process.env.RAKUTEN_REFERER || `${SITE_URL}/`).trim();
const RAKUTEN_ORIGIN = (() => {
  try {
    return new URL(RAKUTEN_REFERER).origin;
  } catch {
    return SITE_URL;
  }
})();

const ONLY_MISSING = process.env.ONLY_MISSING !== 'false';
const DRY_RUN = process.env.DRY_RUN === 'true';
const MAX_LURES = Math.max(1, Number.parseInt(process.env.MAX_LURES || process.env.MAX_PRODUCTS || '100', 10) || 100);
const TARGET_SLUGS = new Set(
  (process.env.SYNC_TARGET_LURES || process.env.SYNC_TARGET_PRODUCTS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

// ルアー本体以外の釣具・パーツを除外するNGワード
export const EXCLUDED_ITEM_KEYWORDS = [
  // ケース・収納・スタンド類
  'ルアーケース',
  'スプーンケース',
  'フックケース',
  'ワレット',
  'スプーンワレット',
  'ルアーワレット',
  'タックルボックス',
  'バッカン',
  'ロッドスタンド',
  // フック・パーツ・小物類
  'フック単体',
  '替えフック',
  'スペアフック',
  '交換フック',
  '交換用フック',
  '替フック',
  'トレブルフック',
  'シングルフック',
  'バーブレスフック',
  'スプリットリング',
  'スナップ',
  'ウエイトシール',
  'シンカー',
  // タックル・ギア類
  'ライン',
  'リーダー',
  'ショックリーダー',
  'ロッド',
  'リール',
  'ランディングネット',
  'リリーサー',
  'フックリリーサー',
  // アパレル・グッズ・メディア
  'ステッカー',
  'キーホルダー',
  'キャップ',
  'Tシャツ',
  'パーカー',
  'グローブ',
  'DVD',
  '雑誌',
  'カタログ',
  // 状態・中古
  '中古',
  'ジャンク',
  '訳あり',
  // セット売り・まとめ売り・福袋（エリアで特に混ざりやすい）
  'カラーセット',
  'セット販売',
  'まとめ売り',
  '福袋',
  'アソート',
  'アソートセット',
  '詰め合わせ',
  'お楽しみ袋',
];

// まとめ売り・セット売りの検出正規表現（例: "5個セット", "3枚セット", "10枚セット" 等）
export const EXCLUDED_SET_PATTERN =
  /(?:\d+\s*(?:個|枚|本|パック|ヶ|組)\s*セット|お買い得セット|お得なセット)/i;

export interface RakutenItem {
  itemCode?: string;
  itemName?: string;
  itemPrice?: number;
  itemUrl?: string;
  affiliateUrl?: string;
  availability?: number;
  reviewCount?: number;
  shopName?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s\-_/()（）「」【】・]+/g, ' ')
    .trim();
}

/**
 * 商品タイトルから重量表記（例: "1.6g", "1.6 g", "1.6グラム"）を抽出する
 */
export function extractWeightsFromTitle(title: string): number[] {
  const norm = normalizeForMatch(title);
  // g または グラム の前の数値を抽出（前後に数字やピリオドが続かないもの）
  const regex = /(?:^|[^0-9a-z.])([0-9]+(?:\.[0-9]+)?)\s*(?:g|グラム)(?![a-z0-9])/gi;
  const weights: number[] = [];
  for (const match of norm.matchAll(regex)) {
    const val = parseFloat(match[1]);
    if (!isNaN(val) && val > 0 && val < 100) {
      weights.push(val);
    }
  }
  return weights;
}

/**
 * バリエーション名が重量表記（例: "1.6g"）かどうかを判定し数値を返す
 */
export function parseWeightFromVariationName(variationName: string): number | null {
  const m = variationName.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*g$/i);
  if (m) {
    const val = parseFloat(m[1]);
    return isNaN(val) ? null : val;
  }
  return null;
}

/**
 * 商品タイトルとバリエーション重量の一致・不一致を判定する
 */
export function isWeightMatching(
  title: string,
  targetWeightG: number | undefined,
  variationName: string
): { matched: boolean; rejected: boolean; reason?: string } {
  if (targetWeightG === undefined || targetWeightG <= 0) {
    return { matched: false, rejected: false };
  }

  const extractedWeights = extractWeightsFromTitle(title);
  const isWeightBasedVariation = parseWeightFromVariationName(variationName) !== null;

  if (extractedWeights.length > 0) {
    const hasTargetWeight = extractedWeights.some(
      (w) => Math.abs(w - targetWeightG) <= 0.05
    );
    if (!hasTargetWeight) {
      return {
        matched: false,
        rejected: true,
        reason: `タイトル記載の重さ (${extractedWeights.join(', ')}g) がターゲット重さ (${targetWeightG}g) と不一致`,
      };
    }
    return { matched: true, rejected: false };
  }

  // タイトルに重さ表記がない場合
  if (isWeightBasedVariation) {
    return {
      matched: false,
      rejected: true,
      reason: `スプーン等の重さバリエーション (${variationName}) に対し、商品タイトルに重さ表記がないため弾く`,
    };
  }

  return { matched: false, rejected: false };
}

function isAmazonSearchFallback(url: string | undefined): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('amazon.co.jp') && parsed.pathname === '/s';
  } catch {
    return true;
  }
}

function isRakutenSearchFallback(url: string | undefined): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.hostname === 'search.rakuten.co.jp';
  } catch {
    return true;
  }
}

function normalizeAmazonLink(
  variation: LureVariation,
  brandName: string,
  lureName: string
): boolean {
  const before = variation.amazonLink;
  const asin = variation.asin?.trim();

  if (asin && /^[A-Z0-9]{10}$/i.test(asin)) {
    const normalizedAsin = asin.toUpperCase();
    variation.asin = normalizedAsin;
    const tagParam = AMAZON_ASSOCIATE_TAG ? `?tag=${encodeURIComponent(AMAZON_ASSOCIATE_TAG)}` : '';
    variation.amazonLink = `https://www.amazon.co.jp/dp/${normalizedAsin}${tagParam}`;
  } else if (isAmazonSearchFallback(variation.amazonLink)) {
    const query = buildLureSearchQuery(brandName, lureName, variation.name);
    const url = new URL('https://www.amazon.co.jp/s');
    url.searchParams.set('k', query);
    if (AMAZON_ASSOCIATE_TAG) {
      url.searchParams.set('tag', AMAZON_ASSOCIATE_TAG);
    }
    variation.amazonLink = url.toString();
  } else if (variation.amazonLink) {
    variation.amazonLink = withAmazonTag(variation.amazonLink, AMAZON_ASSOCIATE_TAG);
  }

  return variation.amazonLink !== before;
}

function normalizeRakutenFallbackLink(
  variation: LureVariation,
  brandName: string,
  lureName: string
): boolean {
  if (!isRakutenSearchFallback(variation.rakutenLink)) {
    return false;
  }
  const before = variation.rakutenLink;
  const query = buildLureSearchQuery(brandName, lureName, variation.name);
  variation.rakutenLink = `https://search.rakuten.co.jp/search/mall/${encodeURIComponent(query)}/`;
  return variation.rakutenLink !== before;
}

async function callRakutenSearchApi(params: Record<string, string>): Promise<RakutenItem[]> {
  const url = new URL(RAKUTEN_SEARCH_ENDPOINT);
  url.searchParams.set('applicationId', RAKUTEN_APP_ID);
  url.searchParams.set('format', 'json');
  url.searchParams.set('formatVersion', '2');
  if (RAKUTEN_AFFILIATE_ID) {
    url.searchParams.set('affiliateId', RAKUTEN_AFFILIATE_ID);
  }
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const res = await fetch(url.toString(), {
    headers: {
      accessKey: RAKUTEN_ACCESS_KEY,
      Referer: RAKUTEN_REFERER,
      Origin: RAKUTEN_ORIGIN,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Rakuten API HTTP ${res.status}: ${errBody.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    Items?: Array<RakutenItem | { Item?: RakutenItem }>;
    items?: Array<RakutenItem | { Item?: RakutenItem }>;
  };

  const rawItems = json.Items ?? json.items ?? [];
  return rawItems.map((entry) => ('Item' in entry && entry.Item ? entry.Item : (entry as RakutenItem)));
}

// 主要メーカーの英日エイリアスマッピング（楽天市場での表記ゆれ吸収用）
const KNOWN_BRAND_NAMES: Record<string, string[]> = {
  forest: ['forest', 'フォレスト'],
  valkein: ['valkein', 'ヴァルケイン', 'バルケイン'],
  mukai: ['mukai', 'ムカイ'],
  nories: ['nories', 'ノリーズ'],
  alfred: ['alfred', 'アルフレッド'],
  daiwa: ['daiwa', 'ダイワ'],
  timon: ['timon', 'ティモン', 'jackall', 'ジャッカル'],
  'lucky craft': ['lucky craft', 'luckycraft', 'ラッキークラフト'],
  luckycraft: ['lucky craft', 'luckycraft', 'ラッキークラフト'],
  smith: ['smith', 'スミス'],
  ivyline: ['ivyline', 'アイビーライン'],
};

export function getBrandKeywords(brandName: string): string[] {
  const norm = normalizeForMatch(brandName);
  const matched = KNOWN_BRAND_NAMES[norm] || KNOWN_BRAND_NAMES[norm.replace(/\s+/g, '')];
  if (matched) {
    return matched;
  }
  return [norm];
}

export function scoreRakutenCandidate(
  item: RakutenItem,
  brandName: string,
  lureName: string,
  variationName: string,
  targetWeightG?: number,
  options?: {
    brandNameJa?: string;
    lureNameJa?: string;
  }
): number {
  if (!item.itemCode || !item.itemName) return -1;
  if (item.availability !== undefined && item.availability !== 1) return -1;

  // エリアルアーの現実的な価格帯（スプーン1枚 ¥300 〜 ジョイントミノー ¥5,000 程度。セット販売を考えて上限は広めに取る）
  const price = item.itemPrice ?? 0;
  if (price < 300 || price > 15000) return -1;

  const titleNorm = normalizeForMatch(item.itemName);
  const compactTitle = titleNorm.replace(/\s+/g, '');

  for (const ng of EXCLUDED_ITEM_KEYWORDS) {
    if (titleNorm.includes(ng.toLowerCase()) || compactTitle.includes(ng.toLowerCase().replace(/\s+/g, ''))) {
      return -1;
    }
  }

  if (EXCLUDED_SET_PATTERN.test(titleNorm) || EXCLUDED_SET_PATTERN.test(item.itemName)) {
    return -1;
  }

  // 重さの一致・不一致判定（重さ違いは弾く）
  const weightCheck = isWeightMatching(item.itemName, targetWeightG, variationName);
  if (weightCheck.rejected) {
    return -1;
  }

  const brandKeywords = [
    ...getBrandKeywords(brandName),
    ...(options?.brandNameJa ? [normalizeForMatch(options.brandNameJa)] : []),
  ];
  const lureKeywords = [
    normalizeForMatch(lureName),
    ...(options?.lureNameJa ? [normalizeForMatch(options.lureNameJa)] : []),
  ]
    .flatMap((k) => k.split(' '))
    .filter((t) => t.length >= 1);

  // ブランドの一致確認（ブランドキーワードのいずれかが含まれているか）
  const brandMatched = brandKeywords.some(
    (bk) => titleNorm.includes(bk) || compactTitle.includes(bk.replace(/\s+/g, ''))
  );

  // ルアー名の一致確認（英日どちらかのルアー名トークンが含まれているか）
  const lureMatched = lureKeywords.some(
    (lk) => (titleNorm.includes(lk) || compactTitle.includes(lk)) && lk.length >= 1
  );

  const lureTokens = normalizeForMatch(buildLureSearchQuery(brandName, lureName))
    .split(' ')
    .filter((t) => t.length >= 2);

  if (lureTokens.length === 0 && !lureMatched) return -1;

  let matchedTokens = 0;
  for (const token of lureTokens) {
    if (titleNorm.includes(token) || compactTitle.includes(token)) {
      matchedTokens += 1;
    }
  }

  // ブランド・ルアー名の英日エイリアスでの一致救済
  if (brandMatched && lureMatched) {
    matchedTokens = Math.max(matchedTokens, Math.max(1, lureTokens.length));
  } else if (brandMatched || lureMatched) {
    matchedTokens = Math.max(matchedTokens, 1);
  }

  const matchRatio = lureTokens.length > 0 ? matchedTokens / lureTokens.length : (lureMatched ? 1 : 0);
  if (matchRatio < 0.5) return -1;

  let score = matchRatio * 100;

  if (['エリア', '管釣', 'トラウト', 'スプーン', 'クランク', 'ミノー', 'ルアー'].some((k) => titleNorm.includes(k))) {
    score += 20;
  }

  if (weightCheck.matched) {
    score += 25;
  }

  const variationTokens = normalizeForMatch(variationName)
    .split(' ')
    .filter((t) => t.length >= 1 && !/^(standard|default)$/i.test(t));
  for (const vt of variationTokens) {
    const regex = new RegExp(`(^|[^a-z0-9])${vt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`, 'i');
    if (regex.test(titleNorm)) {
      score += 15;
    }
  }

  if (item.reviewCount && item.reviewCount > 0) {
    score += Math.min(10, Math.log10(item.reviewCount + 1) * 4);
  }

  return score;
}

async function syncRakutenVariation(
  variation: LureVariation,
  brandName: string,
  lureName: string,
  options?: { brandNameJa?: string; lureNameJa?: string }
): Promise<'verified' | 'updated' | 'skipped' | 'not_found'> {
  if (ONLY_MISSING && variation.rakutenItemCode && !isRakutenSearchFallback(variation.rakutenLink)) {
    return 'skipped';
  }

  if (variation.rakutenItemCode) {
    await sleep(1100);
    try {
      const items = await callRakutenSearchApi({
        itemCode: variation.rakutenItemCode,
        availability: '1',
      });
      const existing = items[0];
      if (existing && existing.itemCode) {
        const freshUrl = existing.affiliateUrl || existing.itemUrl;
        if (freshUrl && freshUrl !== variation.rakutenLink) {
          variation.rakutenLink = freshUrl;
          return 'updated';
        }
        return 'verified';
      }
    } catch (err) {
      console.warn(
        `  ⚠️ [Rakuten verify failed] ${lureName} (${variation.name}): ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const queries = Array.from(
    new Set(
      [
        buildLureSearchQuery(brandName, lureName, variation.name),
        options?.brandNameJa && options?.lureNameJa
          ? buildLureSearchQuery(options.brandNameJa, options.lureNameJa, variation.name)
          : undefined,
        `${buildLureSearchQuery(brandName, lureName, variation.name)} トラウト`,
      ].filter((q): q is string => Boolean(q))
    )
  );

  for (const keyword of queries) {
    await sleep(1100);
    const items = await callRakutenSearchApi({
      keyword,
      hits: '10',
      availability: '1',
      sort: 'standard',
    });

    let bestItem: RakutenItem | null = null;
    let bestScore = -1;

    for (const item of items) {
      const score = scoreRakutenCandidate(
        item,
        brandName,
        lureName,
        variation.name,
        variation.weightG,
        options
      );
      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (bestItem && bestScore >= 75 && bestItem.itemCode) {
      const link = bestItem.affiliateUrl || bestItem.itemUrl;
      if (link) {
        variation.rakutenItemCode = bestItem.itemCode;
        variation.rakutenLink = link;
        console.log(
          `  ✅ [Rakuten] ${lureName} / ${variation.name} -> ${bestItem.itemCode} (¥${bestItem.itemPrice?.toLocaleString() ?? '-'}, score=${bestScore.toFixed(0)})`
        );
        return 'updated';
      }
    }
  }

  return 'not_found';
}

export async function main() {
  const brandsData: { brands: Brand[] } = JSON.parse(fs.readFileSync(BRANDS_JSON, 'utf-8'));
  const luresData: { lures: Lure[] } = JSON.parse(fs.readFileSync(LURES_JSON, 'utf-8'));
  const brandMap = new Map(brandsData.brands.map((b) => [b.id, b]));

  const rakutenEnabled = Boolean(RAKUTEN_APP_ID && RAKUTEN_ACCESS_KEY);

  console.log('--- Area Trout Lure Affiliate Sync ---');
  console.log(`Amazon Associate Tag: ${AMAZON_ASSOCIATE_TAG || '(未設定)'}`);
  console.log(
    `Rakuten API (v20260701): ${rakutenEnabled ? 'ENABLED' : 'SKIPPED (RAKUTEN_APP_ID / RAKUTEN_ACCESS_KEY 未設定)'}`
  );
  console.log(`Options: ONLY_MISSING=${ONLY_MISSING}, MAX_LURES=${MAX_LURES}, DRY_RUN=${DRY_RUN}`);

  let amazonNormalizedCount = 0;
  let rakutenFallbackNormalizedCount = 0;
  let rakutenUpdatedCount = 0;
  let rakutenVerifiedCount = 0;
  let rakutenNotFoundCount = 0;
  let rakutenSkippedCount = 0;
  let rakutenErrors = 0;

  let processedLures = 0;

  for (const lure of luresData.lures) {
    if (TARGET_SLUGS.size > 0 && !TARGET_SLUGS.has(lure.slug.toLowerCase()) && !TARGET_SLUGS.has(lure.id.toLowerCase())) {
      continue;
    }

    const brand = brandMap.get(lure.brandId);
    const brandName = brand?.name || lure.brandId;
    const brandNameJa = brand?.nameJa;
    const displayName = lure.nameJa || lure.name;
    const lureNameJa = lure.nameJa;

    for (const variation of lure.variations) {
      if (normalizeAmazonLink(variation, brandName, displayName)) {
        amazonNormalizedCount += 1;
      }
      if (normalizeRakutenFallbackLink(variation, brandName, displayName)) {
        rakutenFallbackNormalizedCount += 1;
      }
    }

    if (rakutenEnabled && processedLures < MAX_LURES) {
      processedLures += 1;
      console.log(`[Rakuten Sync ${processedLures}/${Math.min(MAX_LURES, luresData.lures.length)}] ${brandName} ${displayName}`);

      for (const variation of lure.variations) {
        try {
          const status = await syncRakutenVariation(variation, brandName, displayName, {
            brandNameJa,
            lureNameJa,
          });
          if (status === 'updated') rakutenUpdatedCount += 1;
          else if (status === 'verified') rakutenVerifiedCount += 1;
          else if (status === 'not_found') rakutenNotFoundCount += 1;
          else rakutenSkippedCount += 1;
        } catch (err) {
          rakutenErrors += 1;
          console.error(
            `  ❌ [Rakuten Error] ${displayName} (${variation.name}): ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    }
  }

  const hasChanges =
    amazonNormalizedCount > 0 || rakutenFallbackNormalizedCount > 0 || rakutenUpdatedCount > 0;

  if (hasChanges && !DRY_RUN) {
    fs.writeFileSync(LURES_JSON, `${JSON.stringify(luresData, null, 2)}\n`, 'utf-8');
    console.log(`\n💾 Updated ${LURES_JSON}`);
  } else if (DRY_RUN) {
    console.log('\nℹ️ DRY_RUN=true のため data/lures.json への書き込みをスキップしました。');
  } else {
    console.log('\nℹ️ 変更はありませんでした。');
  }

  console.log('\n--- 同期結果サマリー ---');
  console.log(`Amazon リンク正規化/タグ付与: ${amazonNormalizedCount} バリエーション`);
  console.log(`楽天 検索フォールバック正規化: ${rakutenFallbackNormalizedCount} バリエーション`);
  if (rakutenEnabled) {
    console.log(
      `楽天 API同期: 更新=${rakutenUpdatedCount}, 在庫確認済=${rakutenVerifiedCount}, スキップ=${rakutenSkippedCount}, 未該当=${rakutenNotFoundCount}, エラー=${rakutenErrors}`
    );
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  (process.argv[1].endsWith('sync_affiliates.ts') || process.argv[1].endsWith('sync_affiliates.js'));

if (isDirectRun && process.env.NODE_ENV !== 'test') {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
