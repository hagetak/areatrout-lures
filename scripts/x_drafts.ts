/**
 * X (Twitter) 投稿下書き生成スクリプト
 *
 * 図鑑の登録データから、Xに投稿する下書き（新着・更新、シチュエーション、比較）をまとめて生成し、
 * Markdown 形式で標準出力に出力します。投稿作業は人間が確認して手動で行います。
 *
 * 使い方:
 *   pnpm exec tsx scripts/x_drafts.ts [--days 14] [--limit 10]
 *
 * オプション:
 *   --days <N>   新着・更新ルアーの対象日数（既定値: 14日）
 *   --limit <N>  各カテゴリの下書き最大出力件数（既定値: 10件）
 *
 * 制約・仕様:
 *   - 全角換算で140字以内（URLは23字としてカウント）
 *   - 140字を超える投稿は出力しない
 *   - ハッシュタグは #エリアトラウト を含めて2個まで
 *   - 絵文字なし、データに無い数字や評価は書かない
 *   - 外部API（Gemini等）は呼ばない
 */

import path from 'node:path';
import { getAllBrands, getAllLures } from '../lib/data';
import { BUOYANCY_LABELS, CATEGORY_LABELS } from '../lib/labels';
import { SCENARIOS, type Scenario } from '../lib/scenarios';
import type { Brand, Lure, LureCategory } from '../lib/types';
import { SITE_URL } from '../lib/utils';

export const X_MAX_LENGTH = 140;
export const X_URL_LENGTH = 23;

/**
 * X (Twitter) の文字数を全角換算でカウントする。
 * - URL（http:// または https:// で始まる空白以外の連続文字列）は長さにかかわらず 23 字としてカウントする。
 * - ASCII 文字 (0x00-0x7F) および半角カタカナ (0xFF61-0xFF9F) は 0.5 字。
 * - 全角文字（ひらがな、カタカナ、漢字、全角英数記号等）は 1.0 字。
 */
export function countXLength(text: string): number {
  const urlRegex = /https?:\/\/[^\s]+/g;
  let total = 0;
  let lastIndex = 0;

  for (const match of text.matchAll(urlRegex)) {
    const nonUrlPart = text.slice(lastIndex, match.index);
    total += countNonUrlLength(nonUrlPart);
    total += X_URL_LENGTH;
    lastIndex = match.index + match[0].length;
  }

  total += countNonUrlLength(text.slice(lastIndex));
  return total;
}

function countNonUrlLength(str: string): number {
  let len = 0;
  for (const ch of str) {
    const code = ch.codePointAt(0) ?? 0;
    // ASCII (0-127) または 半角カタカナ (0xFF61-0xFF9F) は半角 (0.5字)
    if (code <= 0x7f || (code >= 0xff61 && code <= 0xff9f)) {
      len += 0.5;
    } else {
      len += 1.0;
    }
  }
  return len;
}

/**
 * テキストが X の文字数制限（全角換算140字以内）に収まっているか判定する。
 */
export function isWithinXLimit(text: string, limit: number = X_MAX_LENGTH): boolean {
  return countXLength(text) <= limit;
}

/**
 * カテゴリに対応する2つ目のハッシュタグ（#エリアトラウト に続くタグ）を返す。
 */
export function getCategoryHashtag(category: LureCategory): string {
  switch (category) {
    case 'spoon':
      return '#スプーン';
    case 'crank':
      return '#クランク';
    case 'minnow':
      return '#ミノー';
    case 'vibration':
      return '#バイブレーション';
    case 'bottom':
      return '#ボトムルアー';
    case 'topwater':
      return '#トップウォーター';
    default:
      return '#ルアー図鑑';
  }
}

/**
 * メーカーの表示名を取得する。
 */
export function getBrandDisplayName(brand?: Brand): string {
  if (!brand) return '';
  return brand.nameJa || brand.name;
}

/**
 * ルアーの表示名を取得する。
 */
export function getLureDisplayName(lure: Lure): string {
  if (lure.nameJa && lure.nameJa !== lure.name) {
    return `${lure.name}（${lure.nameJa}）`;
  }
  return lure.name;
}

/**
 * ルアーの自重一覧文字列（例: "1.4g / 1.8g / 2.2g"）を生成する。
 * バリエーションが存在しない場合は undefined を返す。
 */
export function formatLureWeights(lure: Lure): string | undefined {
  if (!lure.variations || lure.variations.length === 0) return undefined;
  const weights = Array.from(new Set(lure.variations.map((v) => v.weightG))).sort((a, b) => a - b);
  if (weights.length === 0) return undefined;
  if (weights.length <= 3) {
    return weights.map((w) => `${w}g`).join(' / ');
  }
  return `${weights[0]}g〜${weights[weights.length - 1]}g（全${weights.length}種）`;
}

/**
 * 新着・更新ルアーの下書き投稿文を組み立てる。
 * 140字を超える場合は null を返す。
 */
export function buildNewOrUpdatedDraft(
  lure: Lure,
  brandName: string,
  siteUrl: string = SITE_URL
): string | null {
  const categoryLabel = CATEGORY_LABELS[lure.category] || lure.category;
  const secondTag = getCategoryHashtag(lure.category);
  const url = `${siteUrl.replace(/\/+$/, '')}/lures/${lure.slug}/`;

  const lines: string[] = ['【図鑑データ更新】'];

  const brandPrefix = brandName ? `${brandName}` : '';
  lines.push(`${brandPrefix}「${getLureDisplayName(lure)}」`);
  lines.push(`種別: ${categoryLabel}`);

  const weights = formatLureWeights(lure);
  if (weights) {
    lines.push(`自重: ${weights}`);
  }

  if (lure.buoyancy && BUOYANCY_LABELS[lure.buoyancy]) {
    lines.push(`浮力: ${BUOYANCY_LABELS[lure.buoyancy]}`);
  }

  lines.push('');
  lines.push(url);
  lines.push('');
  lines.push(`#エリアトラウト ${secondTag}`);

  const draft = lines.join('\n');
  if (isWithinXLimit(draft)) {
    return draft;
  }

  // もしルアー名やメーカー名が長く140字を超えた場合、浮力行を省略したコンパクト版を試す
  const compactLines: string[] = [
    '【図鑑データ更新】',
    `${brandPrefix}「${lure.nameJa || lure.name}」`,
    `種別: ${categoryLabel}`,
  ];
  if (weights) {
    compactLines.push(`自重: ${weights}`);
  }
  compactLines.push('');
  compactLines.push(url);
  compactLines.push('');
  compactLines.push(`#エリアトラウト ${secondTag}`);

  const compactDraft = compactLines.join('\n');
  return isWithinXLimit(compactDraft) ? compactDraft : null;
}

/**
 * シチュエーション別の下書き投稿文を組み立てる。
 * 140字を超える場合は null を返す。
 */
export function buildScenarioDraft(
  scenario: Scenario,
  siteUrl: string = SITE_URL
): string | null {
  const url = `${siteUrl.replace(/\/+$/, '')}/scenarios/${scenario.id}/`;
  const lines: string[] = [
    '【シチュエーション別ルアー選び】',
    scenario.label,
    '',
    scenario.description,
    '',
    url,
    '',
    '#エリアトラウト #管釣り',
  ];

  const draft = lines.join('\n');
  return isWithinXLimit(draft) ? draft : null;
}

/**
 * 比較（同じカテゴリで自重が近い2本）の下書き投稿文を組み立てる。
 * 140字を超える場合は null を返す。
 */
export function buildComparisonDraft(
  lure1: Lure,
  lure2: Lure,
  brand1Name: string,
  brand2Name: string,
  weight1: number,
  weight2: number,
  siteUrl: string = SITE_URL
): string | null {
  const base = siteUrl.replace(/\/+$/, '');
  const url1 = `${base}/lures/${lure1.slug}/`;
  const url2 = `${base}/lures/${lure2.slug}/`;
  const categoryLabel = CATEGORY_LABELS[lure1.category] || lure1.category;
  const secondTag = getCategoryHashtag(lure1.category);

  const name1 = lure1.nameJa || lure1.name;
  const name2 = lure2.nameJa || lure2.name;
  const b1 = brand1Name ? `${brand1Name}` : '';
  const b2 = brand2Name ? `${brand2Name}` : '';

  const lines: string[] = [
    `【スペック比較】${categoryLabel}`,
    `・${b1}「${name1}」（${weight1}g）`,
    url1,
    `・${b2}「${name2}」（${weight2}g）`,
    url2,
    '',
    `#エリアトラウト ${secondTag}`,
  ];

  const draft = lines.join('\n');
  return isWithinXLimit(draft) ? draft : null;
}

/**
 * 直近 N 日以内の更新ルアーの下書き一覧を生成する。
 */
export function generateNewOrUpdatedDrafts(
  lures: Lure[],
  brandMap: Map<string, Brand>,
  options: { days?: number; limit?: number; now?: Date; siteUrl?: string } = {}
): string[] {
  const days = options.days ?? 14;
  const limit = options.limit ?? 10;
  const now = options.now ?? new Date();
  const thresholdMs = days * 24 * 60 * 60 * 1000;

  // lastUpdatedAt が直近 N 日以内のルアーをフィルタし、更新日時が新しい順にソート
  const targetLures = lures
    .filter((l) => {
      if (!l.lastUpdatedAt) return false;
      const updated = new Date(l.lastUpdatedAt).getTime();
      return !isNaN(updated) && now.getTime() - updated <= thresholdMs && updated <= now.getTime();
    })
    .sort((a, b) => {
      const timeA = new Date(a.lastUpdatedAt!).getTime();
      const timeB = new Date(b.lastUpdatedAt!).getTime();
      return timeB - timeA;
    });

  const drafts: string[] = [];
  for (const lure of targetLures) {
    if (drafts.length >= limit) break;
    const brand = brandMap.get(lure.brandId);
    const brandName = getBrandDisplayName(brand);
    const draft = buildNewOrUpdatedDraft(lure, brandName, options.siteUrl);
    if (draft) {
      drafts.push(draft);
    }
  }

  return drafts;
}

/**
 * シチュエーション別の下書き一覧を生成する。
 */
export function generateScenarioDrafts(
  scenarios: readonly Scenario[] = SCENARIOS,
  options: { limit?: number; siteUrl?: string } = {}
): string[] {
  const limit = options.limit ?? 10;
  const drafts: string[] = [];

  for (const scenario of scenarios) {
    if (drafts.length >= limit) break;
    const draft = buildScenarioDraft(scenario, options.siteUrl);
    if (draft) {
      drafts.push(draft);
    }
  }

  return drafts;
}

export interface ComparisonPair {
  lure1: Lure;
  lure2: Lure;
  weight1: number;
  weight2: number;
}

/**
 * 同じカテゴリで自重が近い2本のペアを抽出する。
 * カテゴリが偏らないよう、カテゴリ間でラウンドロビンで選出する。
 */
export function findComparisonPairs(lures: Lure[], limit: number = 10): ComparisonPair[] {
  // カテゴリごとに分類
  const byCategory = new Map<LureCategory, Lure[]>();
  for (const lure of lures) {
    if (!lure.variations || lure.variations.length === 0) continue;
    const list = byCategory.get(lure.category) ?? [];
    list.push(lure);
    byCategory.set(lure.category, list);
  }

  const usedLureIds = new Set<string>();
  const categoryPairs = new Map<LureCategory, ComparisonPair[]>();

  // 各カテゴリごとにペア候補を探索
  for (const [cat, catLures] of byCategory) {
    if (catLures.length < 2) continue;
    const list: ComparisonPair[] = [];

    for (let i = 0; i < catLures.length; i++) {
      const l1 = catLures[i];

      for (let j = i + 1; j < catLures.length; j++) {
        const l2 = catLures[j];
        // 異なるメーカー同士を優先
        if (l1.brandId === l2.brandId) continue;

        // もっとも自重が近いバリエーションの組み合わせを探す
        let minDiff = Infinity;
        let bestW1 = 0;
        let bestW2 = 0;

        for (const v1 of l1.variations) {
          for (const v2 of l2.variations) {
            const diff = Math.abs(v1.weightG - v2.weightG);
            if (diff < minDiff) {
              minDiff = diff;
              bestW1 = v1.weightG;
              bestW2 = v2.weightG;
            }
          }
        }

        // 自重差が 0.3g 以内であればペアとして採用
        if (minDiff <= 0.3 && bestW1 > 0 && bestW2 > 0) {
          list.push({
            lure1: l1,
            lure2: l2,
            weight1: bestW1,
            weight2: bestW2,
          });
        }
      }
    }

    if (list.length > 0) {
      categoryPairs.set(cat, list);
    }
  }

  // カテゴリ間をラウンドロビンで巡回して limit 件に達するまで選出
  const pairs: ComparisonPair[] = [];
  let round = 0;
  let hasMore = true;

  while (pairs.length < limit && hasMore) {
    hasMore = false;
    for (const [, list] of categoryPairs) {
      if (round < list.length) {
        hasMore = true;
        const candidate = list[round];
        if (!usedLureIds.has(candidate.lure1.id) && !usedLureIds.has(candidate.lure2.id)) {
          pairs.push(candidate);
          usedLureIds.add(candidate.lure1.id);
          usedLureIds.add(candidate.lure2.id);
          if (pairs.length >= limit) break;
        }
      }
    }
    round++;
    if (round > 100) break; // 無限ループ防止
  }

  return pairs;
}

/**
 * 比較下書きの一覧を生成する。
 */
export function generateComparisonDrafts(
  lures: Lure[],
  brandMap: Map<string, Brand>,
  options: { limit?: number; siteUrl?: string } = {}
): string[] {
  const limit = options.limit ?? 10;
  const pairs = findComparisonPairs(lures, limit);
  const drafts: string[] = [];

  for (const pair of pairs) {
    if (drafts.length >= limit) break;
    const b1 = brandMap.get(pair.lure1.brandId);
    const b2 = brandMap.get(pair.lure2.brandId);
    const brand1Name = getBrandDisplayName(b1);
    const brand2Name = getBrandDisplayName(b2);

    const draft = buildComparisonDraft(
      pair.lure1,
      pair.lure2,
      brand1Name,
      brand2Name,
      pair.weight1,
      pair.weight2,
      options.siteUrl
    );

    if (draft) {
      drafts.push(draft);
    }
  }

  return drafts;
}

export interface DraftsResult {
  newOrUpdated: string[];
  scenarios: string[];
  comparisons: string[];
}

/**
 * 全ての下書き（新着・更新、シチュエーション、比較）を生成する。
 */
export function generateAllDrafts(options: {
  days?: number;
  limit?: number;
  now?: Date;
  siteUrl?: string;
  lures?: Lure[];
  brands?: Brand[];
} = {}): DraftsResult {
  const lures = options.lures ?? getAllLures();
  const brands = options.brands ?? getAllBrands();
  const brandMap = new Map(brands.map((b) => [b.id, b]));

  const newOrUpdated = generateNewOrUpdatedDrafts(lures, brandMap, options);
  const scenarios = generateScenarioDrafts(SCENARIOS, options);
  const comparisons = generateComparisonDrafts(lures, brandMap, options);

  return {
    newOrUpdated,
    scenarios,
    comparisons,
  };
}

/**
 * 生成した下書き一覧を Markdown 形式でフォーマットする。
 */
export function formatDraftsMarkdown(
  result: DraftsResult,
  options: { days: number; limit: number }
): string {
  const sections: string[] = [
    '# X (Twitter) 投稿下書き一覧',
    '',
    `設定: 直近 ${options.days} 日の更新ルアー / 各カテゴリ最大 ${options.limit} 件`,
    '※ 投稿前に内容を確認し、手動で投稿してください。外部 API や AI 生成は使用していません。',
    '',
  ];

  // 1. 新着・更新
  sections.push(`## 1. 新着・更新ルアー（${result.newOrUpdated.length}件）`);
  sections.push('');
  if (result.newOrUpdated.length === 0) {
    sections.push('直近の対象期間内に更新されたルアーはありません。`--days` を広げてお試しください。');
    sections.push('');
  } else {
    result.newOrUpdated.forEach((draft, idx) => {
      const len = countXLength(draft);
      sections.push(`### 1-${idx + 1}（${len}字 / 140字）`);
      sections.push('```text');
      sections.push(draft);
      sections.push('```');
      sections.push('');
    });
  }

  // 2. シチュエーション別
  sections.push(`## 2. シチュエーション別ルアー（${result.scenarios.length}件）`);
  sections.push('');
  result.scenarios.forEach((draft, idx) => {
    const len = countXLength(draft);
    sections.push(`### 2-${idx + 1}（${len}字 / 140字）`);
    sections.push('```text');
    sections.push(draft);
    sections.push('```');
    sections.push('');
  });

  // 3. スペック比較
  sections.push(`## 3. スペック比較（同カテゴリ・近似自重）（${result.comparisons.length}件）`);
  sections.push('');
  if (result.comparisons.length === 0) {
    sections.push('比較対象となるルアーのペアが見つかりませんでした。');
    sections.push('');
  } else {
    result.comparisons.forEach((draft, idx) => {
      const len = countXLength(draft);
      sections.push(`### 3-${idx + 1}（${len}字 / 140字）`);
      sections.push('```text');
      sections.push(draft);
      sections.push('```');
      sections.push('');
    });
  }

  return sections.join('\n');
}

/**
 * コマンドライン引数をパースする。
 */
export function parseArgs(argv: string[]): { days: number; limit: number } {
  let days = 14;
  let limit = 10;

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--days' && argv[i + 1]) {
      const parsed = parseInt(argv[i + 1], 10);
      if (!isNaN(parsed) && parsed > 0) days = parsed;
    }
    if (argv[i] === '--limit' && argv[i + 1]) {
      const parsed = parseInt(argv[i + 1], 10);
      if (!isNaN(parsed) && parsed > 0) limit = parsed;
    }
  }

  return { days, limit };
}

// CLI 実行時のメイン処理
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/x_drafts.ts')) {
  const args = parseArgs(process.argv.slice(2));
  const drafts = generateAllDrafts(args);
  const markdown = formatDraftsMarkdown(drafts, args);
  console.log(markdown);
}
