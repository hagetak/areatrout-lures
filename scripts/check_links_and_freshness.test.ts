import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isUrlIgnored,
  isStatusCodeIgnored,
  collectAllLinks,
  calculateFreshness,
  checkSingleLink,
  checkLinks,
  generateMarkdownReport,
  generateIssueBody,
  LinkCheckIgnoreConfig,
  FreshnessReport,
  LinkCheckSummary,
} from './check_links_and_freshness';
import type { Brand, Lure } from '../lib/types';

describe('scripts/check_links_and_freshness', () => {
  const dummyConfig: LinkCheckIgnoreConfig = {
    ignoredDomains: ['amazon.co.jp', 'rakuten.co.jp'],
    ignoredUrlPrefixes: ['https://www.amazon.co.jp/', 'https://hb.afl.rakuten.co.jp/'],
    ignoredExactUrls: ['https://example.com/special-ignored-page'],
    ignoredPatterns: ['^https?:\\/\\/([a-z0-9_-]+\\.)?twitter\\.com'],
    ignoredStatusCodes: [403, 429],
  };

  describe('isUrlIgnored', () => {
    it('除外ドメイン（サブドメイン含む）を正しく除外判定できる', () => {
      assert.equal(isUrlIgnored('https://amazon.co.jp/dp/B000', dummyConfig).ignored, true);
      assert.equal(isUrlIgnored('https://www.amazon.co.jp/test', dummyConfig).ignored, true);
      assert.equal(isUrlIgnored('https://item.rakuten.co.jp/item123', dummyConfig).ignored, true);
    });

    it('除外URLプレフィックスを正しく除外判定できる', () => {
      assert.equal(
        isUrlIgnored('https://hb.afl.rakuten.co.jp/ichiba/test', dummyConfig).ignored,
        true
      );
    });

    it('完全一致URLを正しく除外判定できる', () => {
      assert.equal(
        isUrlIgnored('https://example.com/special-ignored-page', dummyConfig).ignored,
        true
      );
      assert.equal(
        isUrlIgnored('https://example.com/special-ignored-page-2', dummyConfig).ignored,
        false
      );
    });

    it('正規表現パターンに合致するURLを除外判定できる', () => {
      assert.equal(isUrlIgnored('https://twitter.com/forest_lures', dummyConfig).ignored, true);
      assert.equal(isUrlIgnored('https://api.twitter.com/status', dummyConfig).ignored, true);
    });

    it('対象外の通常URLは除外されない', () => {
      assert.equal(isUrlIgnored('https://www.forestjp.com/products/', dummyConfig).ignored, false);
      assert.equal(isUrlIgnored('https://www.valkein.jp/products/', dummyConfig).ignored, false);
    });

    it('不正なURLまたは空URLは除外される', () => {
      assert.equal(isUrlIgnored('', dummyConfig).ignored, true);
      assert.equal(isUrlIgnored('ftp://ftp.example.com', dummyConfig).ignored, true);
    });
  });

  describe('isStatusCodeIgnored', () => {
    it('403 や 429 など設定されたステータスコードを除外判定できる', () => {
      assert.equal(isStatusCodeIgnored(403, dummyConfig), true);
      assert.equal(isStatusCodeIgnored(429, dummyConfig), true);
      assert.equal(isStatusCodeIgnored(404, dummyConfig), false);
      assert.equal(isStatusCodeIgnored(500, dummyConfig), false);
      assert.equal(isStatusCodeIgnored(200, dummyConfig), false);
    });
  });

  describe('collectAllLinks', () => {
    const dummyBrands: Brand[] = [
      {
        id: 'forest',
        name: 'Forest',
        nameJa: 'フォレスト',
        country: 'JP',
        website: 'https://www.forestjp.com',
        description: '説明',
        priceRange: 'mid',
        slug: 'forest',
        referenceSources: [
          { title: '公式カタログ', url: 'https://www.forestjp.com/catalog' },
        ],
      },
    ];

    const dummyLures: Lure[] = [
      {
        id: 'forest-miu',
        brandId: 'forest',
        name: 'MIU',
        category: 'spoon',
        buoyancy: 'sinking',
        bodyMaterial: 'metal',
        targetFish: ['rainbow'],
        slug: 'miu',
        officialProductUrl: 'https://www.forestjp.com/products/area-spoon/miu/',
        referenceSources: [
          { title: '開発秘話', url: 'https://www.forestjp.com/special/miu/' },
        ],
        variations: [
          {
            name: '2.2g',
            lengthMm: 30,
            weightG: 2.2,
            officialLink: 'https://www.forestjp.com/products/area-spoon/miu/',
            amazonLink: 'https://www.amazon.co.jp/dp/B000',
            rakutenLink: 'https://hb.afl.rakuten.co.jp/item/123',
          },
        ],
      },
    ];

    it('ブランド・ルアーから各種リンクを正しく収集し、重複URLをグルーピングする', () => {
      const links = collectAllLinks(dummyBrands, dummyLures);

      // officialProductUrl と variation.officialLink が同一URLなのでグルーピングされること
      const officialGroup = links.find(
        (l) => l.url === 'https://www.forestjp.com/products/area-spoon/miu/'
      );
      assert.ok(officialGroup, '公式ルアーURLが存在すること');
      assert.equal(officialGroup.occurrences.length, 2, 'ルアー本体とバリエーションで2件ヒット');

      const websiteGroup = links.find((l) => l.url === 'https://www.forestjp.com');
      assert.ok(websiteGroup, 'ブランドWebサイトURLが存在すること');

      const refGroup = links.find((l) => l.url === 'https://www.forestjp.com/catalog');
      assert.ok(refGroup, '参考URLが存在すること');

      // デフォルトではアフィリエイトリンクは含まれない
      const amazonGroup = links.find((l) => l.url.includes('amazon'));
      assert.equal(amazonGroup, undefined);
    });

    it('includeAffiliates オプション有効時にアフィリエイトリンクも収集される', () => {
      const links = collectAllLinks(dummyBrands, dummyLures, { includeAffiliates: true });
      const amazonGroup = links.find((l) => l.url.includes('amazon'));
      assert.ok(amazonGroup, 'Amazonリンクが収集されること');
    });
  });

  describe('calculateFreshness', () => {
    const fixedNow = new Date('2026-12-23T12:00:00.000Z');

    const dummyBrands: Brand[] = [
      {
        id: 'brand-old',
        name: 'Old Brand',
        country: 'JP',
        website: 'https://old.example.com',
        description: '説明',
        priceRange: 'mid',
        slug: 'old-brand',
        lastUpdatedAt: '2026-06-01T00:00:00.000Z', // 約205日前
      },
      {
        id: 'brand-missing',
        name: 'Missing Date Brand',
        country: 'JP',
        website: 'https://missing.example.com',
        description: '説明',
        priceRange: 'mid',
        slug: 'missing-brand',
      },
    ];

    const dummyLures: Lure[] = [
      {
        id: 'lure-recent',
        brandId: 'brand-old',
        name: 'Recent Lure',
        category: 'minnow',
        buoyancy: 'sinking',
        bodyMaterial: 'plastic',
        targetFish: ['yamame'],
        slug: 'recent-lure',
        lastUpdatedAt: '2026-12-20T00:00:00.000Z', // 3日前
        variations: [],
      },
      {
        id: 'lure-mid',
        brandId: 'brand-old',
        name: 'Mid Lure',
        category: 'minnow',
        buoyancy: 'sinking',
        bodyMaterial: 'plastic',
        targetFish: ['yamame'],
        slug: 'mid-lure',
        lastUpdatedAt: '2026-10-01T00:00:00.000Z', // 約83日前
        variations: [],
      },
    ];

    it('最終確認日の古い順（未設定を最上位）にソートして統計を算出する', () => {
      const report = calculateFreshness(dummyBrands, dummyLures, fixedNow);

      assert.equal(report.totalItems, 4);
      assert.equal(report.brandCount, 2);
      assert.equal(report.lureCount, 2);
      assert.equal(report.missingCount, 1);

      // ソート順検証: 未設定(brand-missing) -> 最古(brand-old) -> 中間(lure-mid) -> 最新(lure-recent)
      const slugs = report.itemsSortedOldestFirst.map((i) => i.slug);
      assert.deepEqual(slugs, ['missing-brand', 'old-brand', 'mid-lure', 'recent-lure']);

      assert.equal(report.distribution.missingDate, 1);
      assert.equal(report.distribution.within30Days, 1); // recent-lure (3日)
      assert.equal(report.distribution.days31to90, 1);   // mid-lure (83日)
      assert.equal(report.distribution.over180Days, 1);   // old-brand (205日)
    });
  });

  describe('checkSingleLink', () => {
    it('除外対象のURLは fetch を行わずに ignored を返す', async () => {
      let fetchCalled = false;
      const mockFetch = (async () => {
        fetchCalled = true;
        return new Response('', { status: 200 });
      }) as unknown as typeof fetch;

      const result = await checkSingleLink('https://amazon.co.jp/dp/test', dummyConfig, mockFetch);
      assert.equal(result.status, 'ignored');
      assert.equal(fetchCalled, false);
    });

    it('正常な200レスポンスに対して ok を返す', async () => {
      const mockFetch = (async () => {
        return new Response('OK', { status: 200, statusText: 'OK' });
      }) as unknown as typeof fetch;

      const result = await checkSingleLink('https://www.forestjp.com', dummyConfig, mockFetch);
      assert.equal(result.status, 'ok');
      assert.equal(result.statusCode, 200);
    });

    it('404レスポンスに対して broken を返す', async () => {
      const mockFetch = (async () => {
        return new Response('Not Found', { status: 404, statusText: 'Not Found' });
      }) as unknown as typeof fetch;

      const result = await checkSingleLink('https://example.com/not-found', dummyConfig, mockFetch);
      assert.equal(result.status, 'broken');
      assert.equal(result.statusCode, 404);
    });

    it('403で除外ステータスコード設定されている場合は ignored を返す', async () => {
      const mockFetch = (async () => {
        return new Response('Forbidden', { status: 403, statusText: 'Forbidden' });
      }) as unknown as typeof fetch;

      const result = await checkSingleLink('https://protected.example.com', dummyConfig, mockFetch);
      assert.equal(result.status, 'ignored');
      assert.equal(result.statusCode, 403);
    });

    it('ネットワークエラー発生時に broken を返す', async () => {
      const mockFetch = (async () => {
        throw new Error('ENOTFOUND dns lookup failed');
      }) as unknown as typeof fetch;

      const result = await checkSingleLink('https://invalid.example.com', dummyConfig, mockFetch);
      assert.equal(result.status, 'broken');
      assert.ok(result.errorMessage?.includes('ENOTFOUND'));
    });
  });

  describe('checkLinks', () => {
    it('複数リンクの並行チェックと集計が正しく行われる', async () => {
      const mockFetch = (async (url: string) => {
        if (url.includes('notfound')) {
          return new Response('Not Found', { status: 404 });
        }
        return new Response('OK', { status: 200 });
      }) as unknown as typeof fetch;

      const links = [
        {
          url: 'https://example.com/good-1',
          occurrences: [{ itemType: 'lure' as const, itemId: 'l1', itemSlug: 'l1', itemName: 'L1', fieldName: 'url' }],
        },
        {
          url: 'https://example.com/notfound-2',
          occurrences: [{ itemType: 'lure' as const, itemId: 'l2', itemSlug: 'l2', itemName: 'L2', fieldName: 'url' }],
        },
        {
          url: 'https://amazon.co.jp/ignored',
          occurrences: [{ itemType: 'lure' as const, itemId: 'l3', itemSlug: 'l3', itemName: 'L3', fieldName: 'url' }],
        },
      ];

      const summary = await checkLinks(links, dummyConfig, { fetchFn: mockFetch, concurrency: 2 });
      assert.equal(summary.totalLinks, 3);
      assert.equal(summary.okCount, 1);
      assert.equal(summary.brokenCount, 1);
      assert.equal(summary.ignoredCount, 1);
      assert.equal(summary.brokenLinks.length, 1);
      assert.equal(summary.brokenLinks[0].url, 'https://example.com/notfound-2');
    });
  });

  describe('generateMarkdownReport & generateIssueBody', () => {
    const dummyFreshness: FreshnessReport = {
      totalItems: 2,
      brandCount: 1,
      lureCount: 1,
      missingCount: 0,
      oldestDate: '2026-01-01',
      newestDate: '2026-12-01',
      averageDays: 60,
      itemsSortedOldestFirst: [
        {
          type: 'brand',
          id: 'test-brand',
          slug: 'test-brand',
          name: 'Test Brand',
          lastUpdatedAt: '2026-01-01',
          daysSinceUpdate: 120,
        },
      ],
      distribution: {
        within30Days: 0,
        days31to90: 1,
        days91to180: 1,
        over180Days: 0,
        missingDate: 0,
      },
    };

    it('リンク切れがない場合のレポートを正しくフォーマットする', () => {
      const dummyLinkSummary: LinkCheckSummary = {
        totalLinks: 10,
        okCount: 10,
        brokenCount: 0,
        ignoredCount: 0,
        warningCount: 0,
        results: [],
        brokenLinks: [],
      };

      const md = generateMarkdownReport(dummyFreshness, dummyLinkSummary);
      assert.ok(md.includes('リンク切れは検出されませんでした'));
      assert.ok(md.includes('Test Brand'));
      assert.ok(md.includes('要確認'));
    });

    it('リンク切れがある場合のレポートおよびIssue本文を正しくフォーマットする', () => {
      const dummyLinkSummary: LinkCheckSummary = {
        totalLinks: 10,
        okCount: 9,
        brokenCount: 1,
        ignoredCount: 0,
        warningCount: 0,
        results: [],
        brokenLinks: [
          {
            url: 'https://example.com/broken-page',
            status: 'broken',
            statusCode: 404,
            durationMs: 50,
            occurrences: [
              {
                itemType: 'lure',
                itemId: 'broken-lure',
                itemSlug: 'broken-lure',
                itemName: 'Broken Lure',
                fieldName: 'officialProductUrl',
              },
            ],
          },
        ],
      };

      const md = generateMarkdownReport(dummyFreshness, dummyLinkSummary);
      assert.ok(md.includes('1 件のリンク切れ'));
      assert.ok(md.includes('https://example.com/broken-page'));
      assert.ok(md.includes('Broken Lure'));

      const issue = generateIssueBody(dummyFreshness, dummyLinkSummary);
      assert.ok(issue.includes('## 概要'));
      assert.ok(issue.includes('## 対応手順'));
      assert.ok(issue.includes('https://example.com/broken-page'));
    });
  });
});
