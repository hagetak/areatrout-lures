import * as fs from 'fs';
import * as path from 'path';
import { getAllBrands, getAllLures } from '../lib/data';
import type { Brand, Lure } from '../lib/types';

export interface LinkCheckIgnoreConfig {
  ignoredDomains?: string[];
  ignoredUrlPrefixes?: string[];
  ignoredExactUrls?: string[];
  ignoredPatterns?: string[];
  ignoredStatusCodes?: number[];
  notes?: Record<string, string>;
}

export interface LinkOccurrence {
  itemType: 'brand' | 'lure';
  itemId: string;
  itemSlug: string;
  itemName: string;
  fieldName: string;
}

export interface GroupedLink {
  url: string;
  occurrences: LinkOccurrence[];
}

export type LinkStatus = 'ok' | 'broken' | 'ignored' | 'warning';

export interface LinkCheckResult {
  url: string;
  status: LinkStatus;
  statusCode?: number;
  errorMessage?: string;
  reason?: string;
  durationMs: number;
}

export interface FreshnessItem {
  type: 'brand' | 'lure';
  id: string;
  slug: string;
  name: string;
  lastUpdatedAt?: string;
  daysSinceUpdate: number;
}

export interface FreshnessReport {
  totalItems: number;
  brandCount: number;
  lureCount: number;
  missingCount: number;
  oldestDate?: string;
  newestDate?: string;
  averageDays: number;
  itemsSortedOldestFirst: FreshnessItem[];
  distribution: {
    within30Days: number;
    days31to90: number;
    days91to180: number;
    over180Days: number;
    missingDate: number;
  };
}

export interface LinkCheckSummary {
  totalLinks: number;
  okCount: number;
  brokenCount: number;
  ignoredCount: number;
  warningCount: number;
  results: Array<LinkCheckResult & { occurrences: LinkOccurrence[] }>;
  brokenLinks: Array<LinkCheckResult & { occurrences: LinkOccurrence[] }>;
}

export interface CollectLinksOptions {
  includeAffiliates?: boolean;
  includeImages?: boolean;
}

export interface CheckLinksOptions {
  concurrency?: number;
  timeoutMs?: number;
  maxRetries?: number;
  limit?: number;
  fetchFn?: typeof fetch;
}

/**
 * データ鮮度の区切り（日数）。エリアは新色・新サイズの追加が多いので、
 * 最初は 30・90・180 日で始め、運用しながら見直す。
 */
export const FRESHNESS_BUCKET_DAYS = {
  recent: 30,
  middle: 90,
  old: 180,
} as const;

/** レポートで「古い」として一覧に出す日数の既定値 */
export const DEFAULT_STALE_THRESHOLD_DAYS = FRESHNESS_BUCKET_DAYS.middle;

const DEFAULT_IGNORE_CONFIG_PATH = path.join(process.cwd(), 'data', 'link_check_ignore.json');

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (compatible; AreatroutLureDbBot/1.0; +https://github.com/hagetak/areatrout-lures)';

/**
 * 誤検知除外設定を読み込む。ファイルが存在しない場合はデフォルト設定を返す。
 */
export function loadIgnoreConfig(configPath = DEFAULT_IGNORE_CONFIG_PATH): LinkCheckIgnoreConfig {
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      return JSON.parse(raw);
    }
  } catch (error) {
    console.warn(`[WARN] Failed to load ignore config from ${configPath}:`, error);
  }
  return {
    ignoredDomains: [
      'amazon.co.jp',
      'www.amazon.co.jp',
      'amzn.to',
      'rakuten.co.jp',
      'item.rakuten.co.jp',
      'hb.afl.rakuten.co.jp',
      'a.r10.to',
      'twitter.com',
      'x.com',
      'instagram.com',
    ],
    ignoredUrlPrefixes: [
      'https://www.amazon.co.jp/',
      'https://amzn.to/',
      'https://hb.afl.rakuten.co.jp/',
      'https://item.rakuten.co.jp/',
      'https://a.r10.to/',
    ],
    ignoredExactUrls: [],
    ignoredPatterns: [],
    ignoredStatusCodes: [403, 429],
  };
}

/**
 * URLが除外リストに該当するか判定する。
 */
export function isUrlIgnored(
  url: string,
  config: LinkCheckIgnoreConfig
): { ignored: boolean; reason?: string } {
  const trimmed = url.trim();
  if (!trimmed) {
    return { ignored: true, reason: 'Empty URL' };
  }

  // 非HTTP/HTTPS
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return { ignored: true, reason: 'Non-HTTP protocol' };
  }

  // 完全一致
  if (config.ignoredExactUrls && config.ignoredExactUrls.includes(trimmed)) {
    return { ignored: true, reason: 'Matched ignoredExactUrls' };
  }

  // 前方一致
  if (config.ignoredUrlPrefixes) {
    for (const prefix of config.ignoredUrlPrefixes) {
      if (trimmed.startsWith(prefix)) {
        return { ignored: true, reason: `Matched prefix: ${prefix}` };
      }
    }
  }

  // ドメイン判定
  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();
    if (config.ignoredDomains) {
      for (const domain of config.ignoredDomains) {
        const lowerDomain = domain.toLowerCase();
        if (hostname === lowerDomain || hostname.endsWith(`.${lowerDomain}`)) {
          return { ignored: true, reason: `Matched domain: ${domain}` };
        }
      }
    }
  } catch {
    return { ignored: true, reason: 'Invalid URL format' };
  }

  // 正規表現パターン判定
  if (config.ignoredPatterns) {
    for (const pattern of config.ignoredPatterns) {
      try {
        const regex = new RegExp(pattern, 'i');
        if (regex.test(trimmed)) {
          return { ignored: true, reason: `Matched pattern: ${pattern}` };
        }
      } catch {
        // 不正な正規表現は無視
      }
    }
  }

  return { ignored: false };
}

/**
 * ステータスコードが除外対象（Bot遮断など）か判定する。
 */
export function isStatusCodeIgnored(statusCode: number, config: LinkCheckIgnoreConfig): boolean {
  if (!config.ignoredStatusCodes) return false;
  return config.ignoredStatusCodes.includes(statusCode);
}

/**
 * ブランドおよびルアーデータからリンクを網羅的に収集し、URLごとにグルーピングする。
 */
export function collectAllLinks(
  brands: Brand[],
  lures: Lure[],
  options: CollectLinksOptions = {}
): GroupedLink[] {
  const map = new Map<string, LinkOccurrence[]>();

  const add = (url: string | undefined, occ: LinkOccurrence) => {
    if (!url) return;
    const trimmed = url.trim();
    if (!trimmed) return;
    const list = map.get(trimmed) ?? [];
    list.push(occ);
    map.set(trimmed, list);
  };

  // 1. Brands
  for (const b of brands) {
    add(b.website, {
      itemType: 'brand',
      itemId: b.id,
      itemSlug: b.slug,
      itemName: b.nameJa || b.name,
      fieldName: 'website',
    });

    if (options.includeImages && b.logoSourceUrl) {
      add(b.logoSourceUrl, {
        itemType: 'brand',
        itemId: b.id,
        itemSlug: b.slug,
        itemName: b.nameJa || b.name,
        fieldName: 'logoSourceUrl',
      });
    }

    if (b.referenceSources) {
      for (let i = 0; i < b.referenceSources.length; i++) {
        add(b.referenceSources[i].url, {
          itemType: 'brand',
          itemId: b.id,
          itemSlug: b.slug,
          itemName: b.nameJa || b.name,
          fieldName: `referenceSources[${i}]: ${b.referenceSources[i].title || '無題'}`,
        });
      }
    }
  }

  // 2. Lures
  for (const l of lures) {
    add(l.officialProductUrl, {
      itemType: 'lure',
      itemId: l.id,
      itemSlug: l.slug,
      itemName: l.nameJa || l.name,
      fieldName: 'officialProductUrl',
    });

    if (options.includeImages && l.imageSourceUrl) {
      add(l.imageSourceUrl, {
        itemType: 'lure',
        itemId: l.id,
        itemSlug: l.slug,
        itemName: l.nameJa || l.name,
        fieldName: 'imageSourceUrl',
      });
    }

    if (l.referenceSources) {
      for (let i = 0; i < l.referenceSources.length; i++) {
        add(l.referenceSources[i].url, {
          itemType: 'lure',
          itemId: l.id,
          itemSlug: l.slug,
          itemName: l.nameJa || l.name,
          fieldName: `referenceSources[${i}]: ${l.referenceSources[i].title || '無題'}`,
        });
      }
    }

    if (l.variations) {
      for (let i = 0; i < l.variations.length; i++) {
        const v = l.variations[i];
        if (v.officialLink) {
          add(v.officialLink, {
            itemType: 'lure',
            itemId: l.id,
            itemSlug: l.slug,
            itemName: `${l.nameJa || l.name} (${v.name})`,
            fieldName: `variations[${i}].officialLink`,
          });
        }
        if (options.includeAffiliates) {
          if (v.amazonLink) {
            add(v.amazonLink, {
              itemType: 'lure',
              itemId: l.id,
              itemSlug: l.slug,
              itemName: `${l.nameJa || l.name} (${v.name})`,
              fieldName: `variations[${i}].amazonLink`,
            });
          }
          if (v.rakutenLink) {
            add(v.rakutenLink, {
              itemType: 'lure',
              itemId: l.id,
              itemSlug: l.slug,
              itemName: `${l.nameJa || l.name} (${v.name})`,
              fieldName: `variations[${i}].rakutenLink`,
            });
          }
        }
      }
    }
  }

  const grouped: GroupedLink[] = [];
  for (const [url, occurrences] of map.entries()) {
    grouped.push({ url, occurrences });
  }

  return grouped;
}

/**
 * データの鮮度（lastUpdatedAt）を集計し、古い順にソートしたレポートを作成する。
 */
export function calculateFreshness(
  brands: Brand[],
  lures: Lure[],
  now = new Date()
): FreshnessReport {
  const items: FreshnessItem[] = [];
  const nowMs = now.getTime();

  for (const b of brands) {
    let days = Infinity;
    if (b.lastUpdatedAt) {
      const updatedMs = new Date(b.lastUpdatedAt).getTime();
      if (!Number.isNaN(updatedMs)) {
        days = Math.max(0, Math.floor((nowMs - updatedMs) / (1000 * 60 * 60 * 24)));
      }
    }
    items.push({
      type: 'brand',
      id: b.id,
      slug: b.slug,
      name: b.nameJa || b.name,
      lastUpdatedAt: b.lastUpdatedAt,
      daysSinceUpdate: days,
    });
  }

  for (const l of lures) {
    let days = Infinity;
    if (l.lastUpdatedAt) {
      const updatedMs = new Date(l.lastUpdatedAt).getTime();
      if (!Number.isNaN(updatedMs)) {
        days = Math.max(0, Math.floor((nowMs - updatedMs) / (1000 * 60 * 60 * 24)));
      }
    }
    items.push({
      type: 'lure',
      id: l.id,
      slug: l.slug,
      name: l.nameJa || l.name,
      lastUpdatedAt: l.lastUpdatedAt,
      daysSinceUpdate: days,
    });
  }

  // 古い順にソート: 未設定(Infinity)が最上位、次いで daysSinceUpdate の降順（経過日数が大きい順＝更新日が古い順）
  items.sort((a, b) => {
    if (a.daysSinceUpdate === Infinity && b.daysSinceUpdate === Infinity) return 0;
    if (a.daysSinceUpdate === Infinity) return -1;
    if (b.daysSinceUpdate === Infinity) return 1;
    return b.daysSinceUpdate - a.daysSinceUpdate;
  });

  const validDates = items
    .map((i) => i.lastUpdatedAt)
    .filter((d): d is string => !!d && !Number.isNaN(new Date(d).getTime()))
    .sort();

  const oldestDate = validDates.length > 0 ? validDates[0] : undefined;
  const newestDate = validDates.length > 0 ? validDates[validDates.length - 1] : undefined;

  let totalDays = 0;
  let validCount = 0;
  let within30Days = 0;
  let days31to90 = 0;
  let days91to180 = 0;
  let over180Days = 0;
  let missingDate = 0;

  for (const item of items) {
    if (item.daysSinceUpdate === Infinity) {
      missingDate++;
    } else {
      totalDays += item.daysSinceUpdate;
      validCount++;
      if (item.daysSinceUpdate <= FRESHNESS_BUCKET_DAYS.recent) {
        within30Days++;
      } else if (item.daysSinceUpdate <= FRESHNESS_BUCKET_DAYS.middle) {
        days31to90++;
      } else if (item.daysSinceUpdate <= FRESHNESS_BUCKET_DAYS.old) {
        days91to180++;
      } else {
        over180Days++;
      }
    }
  }

  const averageDays = validCount > 0 ? Math.round(totalDays / validCount) : 0;

  return {
    totalItems: items.length,
    brandCount: brands.length,
    lureCount: lures.length,
    missingCount: missingDate,
    oldestDate,
    newestDate,
    averageDays,
    itemsSortedOldestFirst: items,
    distribution: {
      within30Days,
      days31to90,
      days91to180,
      over180Days,
      missingDate,
    },
  };
}

/**
 * 1つのURLに対してHTTP HEAD/GETリクエストを行いステータスを判定する。
 */
export async function checkSingleLink(
  url: string,
  config: LinkCheckIgnoreConfig,
  fetchFn: typeof fetch = fetch,
  timeoutMs = 10000
): Promise<LinkCheckResult> {
  const start = Date.now();

  const ignoreCheck = isUrlIgnored(url, config);
  if (ignoreCheck.ignored) {
    return {
      url,
      status: 'ignored',
      reason: ignoreCheck.reason,
      durationMs: Date.now() - start,
    };
  }

  // HEAD -> (405などの場合に) GET で検証
  const methods: Array<'HEAD' | 'GET'> = ['HEAD', 'GET'];
  let lastError: unknown = null;
  let lastStatusCode: number | undefined;

  for (const method of methods) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const res = await fetchFn(url, {
        method,
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          Accept: '*/*',
        },
        redirect: 'follow',
        signal: controller.signal,
      });

      clearTimeout(timer);
      lastStatusCode = res.status;

      // 2xx または 3xx は OK
      if (res.status >= 200 && res.status < 400) {
        return {
          url,
          status: 'ok',
          statusCode: res.status,
          durationMs: Date.now() - start,
        };
      }

      // 除外ステータスコード（例: 403 Forbidden, 429 Too Many Requests などBot遮断）
      if (isStatusCodeIgnored(res.status, config)) {
        return {
          url,
          status: 'ignored',
          statusCode: res.status,
          reason: `HTTP ${res.status} (Matched ignoredStatusCodes)`,
          durationMs: Date.now() - start,
        };
      }

      // HEADで 405 (Method Not Allowed) や 400 (Bad Request) の場合は GET で再試行
      if (method === 'HEAD' && (res.status === 405 || res.status === 400 || res.status === 403)) {
        continue;
      }

      // 404, 410, 5xx 等はリンク切れ
      return {
        url,
        status: 'broken',
        statusCode: res.status,
        errorMessage: `HTTP ${res.status} ${res.statusText || ''}`.trim(),
        durationMs: Date.now() - start,
      };
    } catch (error) {
      lastError = error;
      // HEAD で失敗した場合は GET で再試行
      if (method === 'HEAD') continue;
    }
  }

  const errorMsg = lastError instanceof Error ? lastError.message : String(lastError || 'Unknown error');
  return {
    url,
    status: 'broken',
    statusCode: lastStatusCode,
    errorMessage: errorMsg.includes('aborted') ? `Timeout after ${timeoutMs}ms` : errorMsg,
    durationMs: Date.now() - start,
  };
}

/**
 * 複数URLを並行度を制御しつつチェックする。
 */
export async function checkLinks(
  groupedLinks: GroupedLink[],
  config: LinkCheckIgnoreConfig,
  options: CheckLinksOptions = {}
): Promise<LinkCheckSummary> {
  const {
    concurrency = 5,
    timeoutMs = 10000,
    limit,
    fetchFn = fetch,
  } = options;

  const targetLinks = typeof limit === 'number' && limit > 0
    ? groupedLinks.slice(0, limit)
    : groupedLinks;

  const results: Array<LinkCheckResult & { occurrences: LinkOccurrence[] }> = [];
  const brokenLinks: Array<LinkCheckResult & { occurrences: LinkOccurrence[] }> = [];

  let okCount = 0;
  let brokenCount = 0;
  let ignoredCount = 0;
  let warningCount = 0;

  // キュー方式で並行処理
  let index = 0;
  const worker = async () => {
    while (index < targetLinks.length) {
      const currentIndex = index++;
      const item = targetLinks[currentIndex];
      const result = await checkSingleLink(item.url, config, fetchFn, timeoutMs);

      const combined = { ...result, occurrences: item.occurrences };
      results.push(combined);

      switch (result.status) {
        case 'ok':
          okCount++;
          break;
        case 'broken':
          brokenCount++;
          brokenLinks.push(combined);
          break;
        case 'ignored':
          ignoredCount++;
          break;
        case 'warning':
          warningCount++;
          break;
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, targetLinks.length) }, () => worker());
  await Promise.all(workers);

  return {
    totalLinks: targetLinks.length,
    okCount,
    brokenCount,
    ignoredCount,
    warningCount,
    results,
    brokenLinks,
  };
}

/**
 * マークダウン形式の総合レポートを作成する。
 */
export function generateMarkdownReport(
  freshness: FreshnessReport,
  linkSummary: LinkCheckSummary,
  options: {
    freshnessTop?: number;
    thresholdDays?: number;
    title?: string;
  } = {}
): string {
  const {
    freshnessTop = 20,
    thresholdDays = DEFAULT_STALE_THRESHOLD_DAYS,
    title = 'エリアトラウトルアー図鑑: リンク切れ・データ鮮度チェック レポート',
  } = options;

  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19) + ' UTC';

  const lines: string[] = [];
  lines.push(`# ${title}`);
  lines.push(`- **実行日時**: ${nowStr}`);
  lines.push(`- **総登録メーカー数**: ${freshness.brandCount} 社`);
  lines.push(`- **総登録ルアー数**: ${freshness.lureCount} 種`);
  lines.push('');

  // 1. リンク切れチェック結果
  lines.push('## 1. リンク切れチェック結果');
  lines.push(`- **検査リンク総数**: ${linkSummary.totalLinks} 件`);
  lines.push(`- **正常 (OK)**: ${linkSummary.okCount} 件`);
  lines.push(`- **リンク切れ (Broken)**: ${linkSummary.brokenCount} 件`);
  lines.push(`- **除外 (Ignored / Bot対策等)**: ${linkSummary.ignoredCount} 件`);
  if (linkSummary.warningCount > 0) {
    lines.push(`- **警告 (Warning)**: ${linkSummary.warningCount} 件`);
  }
  lines.push('');

  if (linkSummary.brokenLinks.length === 0) {
    lines.push('✅ **リンク切れは検出されませんでした。** すべてのリンクが正常または除外設定されています。');
  } else {
    lines.push(`⚠️ **${linkSummary.brokenLinks.length} 件のリンク切れ（接続不可）が検出されました。**`);
    lines.push('');
    lines.push('| 状態 / コード | 該当URL | 掲載アイテム | 掲載フィールド |');
    lines.push('|---|---|---|---|');
    for (const b of linkSummary.brokenLinks) {
      const statusText = b.statusCode ? `HTTP ${b.statusCode}` : (b.errorMessage || 'エラー');
      const itemsText = b.occurrences
        .map((o) => `\`${o.itemType}\` [${o.itemName}](/${o.itemType}s/${o.itemSlug}/)`)
        .slice(0, 3)
        .join('<br>');
      const fieldsText = b.occurrences
        .map((o) => `\`${o.fieldName}\``)
        .slice(0, 3)
        .join('<br>');

      lines.push(`| ${escapeMarkdown(statusText)} | [${escapeMarkdown(b.url)}](${b.url}) | ${itemsText} | ${fieldsText} |`);
    }
    lines.push('');
    lines.push('> **※ 誤検知の場合**: 一時的なサーバーダウンやBot拒否（WAF等）の場合は、`data/link_check_ignore.json` にURLまたはドメインを追加してください。');
  }
  lines.push('');

  // 2. データ鮮度レポート（古い順）
  lines.push('## 2. データ鮮度レポート（最終確認日: 古い順）');
  lines.push(`- **平均経過日数**: 約 ${freshness.averageDays} 日`);
  lines.push(`- **最も古いデータ更新日**: ${freshness.oldestDate || '未設定'}`);
  lines.push(`- **最新データ更新日**: ${freshness.newestDate || '未設定'}`);
  lines.push(`- **最終確認日未設定**: ${freshness.missingCount} 件`);
  lines.push('');
  lines.push('### 鮮度分布');
  const { recent, middle, old } = FRESHNESS_BUCKET_DAYS;
  lines.push(`- **${recent}日以内**: ${freshness.distribution.within30Days} 件`);
  lines.push(`- **${recent + 1}〜${middle}日**: ${freshness.distribution.days31to90} 件`);
  lines.push(`- **${middle + 1}〜${old}日**: ${freshness.distribution.days91to180} 件`);
  lines.push(`- **${old}日超**: ${freshness.distribution.over180Days} 件`);
  lines.push(`- **未設定**: ${freshness.distribution.missingDate} 件`);
  lines.push('');

  const topItems = freshness.itemsSortedOldestFirst.slice(0, freshnessTop);
  lines.push(`### 優先確認データ TOP ${topItems.length}（最終確認が古い順）`);
  lines.push('');
  lines.push('| 区分 | 名前 | スラッグ | 最終確認日 | 経過日数 | 判定 |');
  lines.push('|---|---|---|---|---|---|');

  for (const item of topItems) {
    const typeLabel = item.type === 'brand' ? 'メーカー' : 'ルアー';
    const dateLabel = item.lastUpdatedAt ? item.lastUpdatedAt.substring(0, 10) : '未設定';
    const daysLabel = item.daysSinceUpdate === Infinity ? '未確認' : `${item.daysSinceUpdate} 日`;
    const alertLabel = item.daysSinceUpdate >= thresholdDays ? '⚠️ 要確認' : '良好';

    lines.push(
      `| ${typeLabel} | [${escapeMarkdown(item.name)}](/${item.type}s/${item.slug}/) | \`${item.slug}\` | ${dateLabel} | ${daysLabel} | ${alertLabel} |`
    );
  }

  lines.push('');
  lines.push('---');
  lines.push('*(このレポートは GitHub Actions ワークフローによって自動生成されています。自動修正は行われません)*');

  return lines.join('\n');
}

/**
 * リンク切れ検知時に自動起票する GitHub Issue の本文を生成する。
 */
export function generateIssueBody(
  freshness: FreshnessReport,
  linkSummary: LinkCheckSummary,
  options: { thresholdDays?: number } = {}
): string {
  const report = generateMarkdownReport(freshness, linkSummary, options);

  const lines: string[] = [];
  lines.push('## 概要');
  lines.push('定期リンク切れ・データ鮮度チェックにおいて、リンク切れまたは要確認のデータが検出されました。');
  lines.push('本Issueを確認し、公式サイトのURL変更への対応や誤検知リストの更新、データの再確認を実施してください。');
  lines.push('');
  lines.push('## 対応手順');
  lines.push('1. **リンク切れの確認**: 該当URLにブラウザ等からアクセスし、URLが変更されているか、ページが消失したか確認してください。');
  lines.push('2. **データ更新**: URLが変更された場合は `data/lures.json` や `data/brands.json` の該当項目と `lastUpdatedAt` を更新してください。');
  lines.push('3. **誤検知の場合**: WAFやBot対策による誤検知と判明した場合は、`data/link_check_ignore.json` の `ignoredDomains` や `ignoredUrlPrefixes` に追加してください。');
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(report);

  return lines.join('\n');
}

function escapeMarkdown(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

// ============================================================================
// CLI エントリーポイント
// ============================================================================

export async function runCli(): Promise<{ success: boolean; brokenCount: number }> {
  const args = process.argv.slice(2);

  const getArgValue = (flag: string): string | undefined => {
    const idx = args.indexOf(flag);
    if (idx !== -1 && idx + 1 < args.length) {
      return args[idx + 1];
    }
    return undefined;
  };

  const hasFlag = (flag: string): boolean => args.includes(flag);

  const outputPath = getArgValue('--output') || 'data_freshness_report.md';
  const issueOutputPath = getArgValue('--issue-output');
  const ignoreConfigPath = getArgValue('--ignore-config') || DEFAULT_IGNORE_CONFIG_PATH;
  const limit = getArgValue('--limit') ? parseInt(getArgValue('--limit')!, 10) : undefined;
  const concurrency = getArgValue('--concurrency') ? parseInt(getArgValue('--concurrency')!, 10) : 5;
  const timeoutMs = getArgValue('--timeout') ? parseInt(getArgValue('--timeout')!, 10) : 10000;
  const failOnBroken = hasFlag('--fail-on-broken');
  const includeAffiliates = hasFlag('--include-affiliates');
  const includeImages = hasFlag('--include-images');

  console.log('=== エリアトラウトルアー図鑑: リンク切れ・データ鮮度チェック開始 ===');

  // 1. データの読み込み
  const brands = getAllBrands();
  const lures = getAllLures();
  console.log(`[DATA] 読み込み完了: ブランド ${brands.length} 件 / ルアー ${lures.length} 件`);

  // 2. 誤検知除外設定の読み込み
  const ignoreConfig = loadIgnoreConfig(ignoreConfigPath);
  console.log(`[CONFIG] 誤検知除外設定: ドメイン ${ignoreConfig.ignoredDomains?.length || 0} 件, 前方一致 ${ignoreConfig.ignoredUrlPrefixes?.length || 0} 件`);

  // 3. データ鮮度集計
  const freshness = calculateFreshness(brands, lures);
  console.log(`[FRESHNESS] 平均経過日数: ${freshness.averageDays} 日 / 最古: ${freshness.oldestDate} / 最新: ${freshness.newestDate}`);

  // 4. リンク収集
  const links = collectAllLinks(brands, lures, { includeAffiliates, includeImages });
  console.log(`[LINKS] ユニークURL収集数: ${links.length} 件 (制限: ${limit || 'なし'})`);

  // 5. リンクチェック実行
  console.log(`[CHECK] リンクチェック実行中 (並行数: ${concurrency}, タイムアウト: ${timeoutMs}ms)...`);
  const linkSummary = await checkLinks(links, ignoreConfig, {
    concurrency,
    timeoutMs,
    limit,
  });

  console.log(`[RESULT] 総リンク: ${linkSummary.totalLinks} 件 | OK: ${linkSummary.okCount} | Broken: ${linkSummary.brokenCount} | Ignored: ${linkSummary.ignoredCount}`);

  // 6. レポート出力
  const reportMd = generateMarkdownReport(freshness, linkSummary);
  fs.writeFileSync(outputPath, reportMd, 'utf8');
  console.log(`[REPORT] レポート出力完了: ${outputPath}`);

  // GitHub Actions Step Summary への書き込み
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, reportMd + '\n', 'utf8');
      console.log('[REPORT] $GITHUB_STEP_SUMMARY へ追記しました。');
    } catch (e) {
      console.warn('[WARN] GITHUB_STEP_SUMMARY への書き込み失敗:', e);
    }
  }

  // Issue用Markdownの出力
  if (issueOutputPath) {
    const issueBody = generateIssueBody(freshness, linkSummary);
    fs.writeFileSync(issueOutputPath, issueBody, 'utf8');
    console.log(`[ISSUE] Issue本文出力完了: ${issueOutputPath}`);
  }

  if (linkSummary.brokenCount > 0) {
    console.warn(`[WARN] リンク切れが ${linkSummary.brokenCount} 件検出されました。`);
    if (failOnBroken) {
      return { success: false, brokenCount: linkSummary.brokenCount };
    }
  } else {
    console.log('✅ リンク切れは検出されませんでした。');
  }

  return { success: true, brokenCount: linkSummary.brokenCount };
}

// 直接実行された場合のみ CLI を起動
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  runCli().then(({ success }) => {
    if (!success) {
      process.exit(1);
    }
  }).catch((err) => {
    console.error('Fatal error during link and freshness check:', err);
    process.exit(1);
  });
}
