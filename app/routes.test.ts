import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import robots from './robots';
import sitemap from './sitemap';
import { generateMetadata as generateSpoonWeightsMetadata } from './spoons/weights/page';
import { metadata as glossaryMetadata } from './glossary/page';
import { generateStaticParams as generateScenarioStaticParams } from './scenarios/[id]/page';
import { GET as getSearchIndex } from './search-index.json/route';
import { getAllBrands, getAllLures, getListedBrands, getSearchItems } from '@/lib/data';
import { getAllArticles } from '@/lib/articles';
import { toLureListItems } from '@/lib/listData';
import { hasLurePageContent } from '@/lib/content';
import {
  MIN_SCENARIO_LURES,
  SCENARIOS,
  getLuresForScenario,
  getScenariosWithMinLures,
} from '@/lib/scenarios';
import { toValidDate } from '@/lib/sitemap';
import { SITE_URL } from '@/lib/utils';

describe('app/robots.ts', () => {
  test('全クローラーにルートを許可し sitemap.xml を指す', () => {
    const result = robots();
    assert.deepEqual(result.rules, { userAgent: '*', allow: '/' });
    assert.equal(result.sitemap, `${SITE_URL}/sitemap.xml`);
  });
});

describe('app/sitemap.ts', () => {
  test('固定ページ・本文ありルアー・掲載対象メーカー・5件以上のシナリオのみを重複なく末尾スラッシュ付きで出力する', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    // 重複 URL がないこと
    assert.equal(new Set(urls).size, urls.length, 'sitemap に重複 URL がある');

    // 全 URL が末尾スラッシュ付きで SITE_URL 始まり、lastModified が有効な Date、priority と changeFrequency が適正
    const validFrequencies = new Set(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']);
    for (const entry of entries) {
      assert.ok(entry.url.startsWith(`${SITE_URL}/`), `不正な URL: ${entry.url}`);
      assert.ok(entry.url.endsWith('/'), `末尾スラッシュがない URL: ${entry.url}`);
      assert.ok(entry.lastModified instanceof Date && !Number.isNaN(entry.lastModified.getTime()));
      assert.ok(
        typeof entry.priority === 'number' && entry.priority >= 0.1 && entry.priority <= 1.0,
        `不正な priority: ${entry.priority} (${entry.url})`
      );
      if (entry.changeFrequency) {
        assert.ok(validFrequencies.has(entry.changeFrequency), `不正な changeFrequency: ${entry.changeFrequency}`);
      }
    }

    // 一覧ページの lastModified は配下のルアー・メーカーの最新更新日時（あれば）にそろう
    const lastModOf = (path: string) =>
      (entries.find((e) => e.url === `${SITE_URL}${path}`)?.lastModified as Date).getTime();
    const lureTimes = getAllLures()
      .map((l) => toValidDate(l.lastUpdatedAt)?.getTime())
      .filter((t): t is number => typeof t === 'number');
    if (lureTimes.length > 0) {
      assert.equal(lastModOf('/lures/'), Math.max(...lureTimes));
      assert.ok(lastModOf('/') >= Math.max(...lureTimes));
    }

    // 固定ページが含まれる
    for (const staticPath of ['/', '/brands/', '/lures/', '/articles/', '/spoons/weights/', '/glossary/', '/about/', '/privacy/', '/contact/']) {
      assert.ok(urls.includes(`${SITE_URL}${staticPath}`), `固定ページが不足: ${staticPath}`);
    }

    // 公開記事がすべて含まれる
    const articles = getAllArticles();
    assert.ok(articles.length > 0, '公開記事が0件');
    for (const a of articles) {
      assert.ok(urls.includes(`${SITE_URL}/articles/${a.slug}/`), `記事が不足: ${a.slug}`);
    }

    // 5件以上のシナリオページが含まれ、5件未満のシナリオ（もしあれば）は除外される
    const allBrands = getAllBrands();
    const allLures = toLureListItems(getAllLures(), allBrands);
    const availableScenarioIds = new Set(getScenariosWithMinLures(allLures, allBrands).map((s) => s.id));
    for (const scenario of SCENARIOS) {
      const scenarioUrl = `${SITE_URL}/scenarios/${scenario.id}/`;
      if (availableScenarioIds.has(scenario.id)) {
        assert.ok(urls.includes(scenarioUrl), `5件以上のシナリオが sitemap に不足: ${scenario.id}`);
      } else {
        assert.ok(!urls.includes(scenarioUrl), `5件未満のシナリオが sitemap に含まれている: ${scenario.id}`);
      }
    }

    // 本文のあるルアーのみ含まれ、本文のないルアーは除外される
    const lures = getAllLures();
    for (const l of lures) {
      const lureUrl = `${SITE_URL}/lures/${l.slug}/`;
      if (hasLurePageContent(l.slug)) {
        assert.ok(urls.includes(lureUrl), `本文ありルアーが不足: ${l.slug}`);
      } else {
        assert.ok(!urls.includes(lureUrl), `本文なしルアーが含まれている: ${l.slug}`);
      }
    }

    // ルアー1件以上のメーカーのみ含まれ、0件のメーカーは除外される
    const listedBrandIds = new Set(getListedBrands().map((b) => b.id));
    for (const b of getAllBrands()) {
      const brandUrl = `${SITE_URL}/brands/${b.slug}/`;
      if (listedBrandIds.has(b.id)) {
        assert.ok(urls.includes(brandUrl), `掲載メーカーが不足: ${b.slug}`);
      } else {
        assert.ok(!urls.includes(brandUrl), `ルアー0件メーカーが含まれている: ${b.slug}`);
      }
    }
  });
});

describe('app/scenarios/[id]/page.tsx generateStaticParams', () => {
  test('5件以上のシナリオのみページ生成パラメータを返す', () => {
    const params = generateScenarioStaticParams();
    assert.ok(params.length >= 1, '生成対象シナリオが0件');

    const allBrands = getAllBrands();
    const allLures = toLureListItems(getAllLures(), allBrands);

    // 生成された全パラメータのシナリオが5件以上を満たしていること
    for (const p of params) {
      const scenario = SCENARIOS.find((s) => s.id === p.id);
      assert.ok(scenario, `未知のシナリオ ID: ${p.id}`);
      const lures = getLuresForScenario(scenario, allLures, allBrands);
      assert.ok(
        lures.length >= MIN_SCENARIO_LURES,
        `該当が${MIN_SCENARIO_LURES}件未満のシナリオが生成されている: ${p.id} (${lures.length}件)`
      );
    }

    // 現在のデータでは 6 つすべてのシナリオが 5 件以上あり生成されること
    assert.equal(params.length, SCENARIOS.length);
  });
});

describe('app/search-index.json/route.ts', () => {
  test('GET() が getSearchItems() と一致する JSON 配列を返す', async () => {
    const response = await getSearchIndex();
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.ok(Array.isArray(body));
    assert.deepEqual(body, JSON.parse(JSON.stringify(getSearchItems())));
  });
});

describe('app/spoons/weights/page.tsx', () => {
  test('generateMetadata() が正しくタイトルと canonical URL を返す', async () => {
    const meta = await generateSpoonWeightsMetadata();
    assert.ok(typeof meta.title === 'string' && meta.title.includes('スプーンの重さ早見表'));
    assert.equal(meta.alternates?.canonical, '/spoons/weights/');
  });
});

describe('app/glossary/page.tsx', () => {
  test('metadata が正しくタイトルと canonical URL を返す', () => {
    assert.ok(typeof glossaryMetadata.title === 'string' && glossaryMetadata.title.includes('用語集'));
    assert.equal(glossaryMetadata.alternates?.canonical, '/glossary/');
  });
});

