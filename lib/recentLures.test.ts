import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Lure } from './types';
import {
  parseDateToMs,
  sortLuresByLastUpdatedAt,
  getRecentLures,
  escapeXml,
  buildLureRssFeed,
} from './recentLures';

function createMockLure(overrides: Partial<Lure>): Lure {
  return {
    id: 'test-id',
    brandId: 'test-brand',
    name: 'Test Lure',
    nameJa: 'テストルアー',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    slug: 'test-lure',
    variations: [
      {
        name: '1.5g',
        weightG: 1.5,
      },
    ],
    ...overrides,
  };
}

test('parseDateToMs: 日付のパースと無効値の判定', () => {
  assert.equal(typeof parseDateToMs('2026-12-24T12:00:00.000Z'), 'number');
  assert.equal(parseDateToMs('2026-12-24T00:00:00.000Z'), new Date('2026-12-24T00:00:00.000Z').getTime());

  // 無効・空値
  assert.equal(parseDateToMs(undefined), undefined);
  assert.equal(parseDateToMs(null), undefined);
  assert.equal(parseDateToMs(''), undefined);
  assert.equal(parseDateToMs('   '), undefined);
  assert.equal(parseDateToMs('invalid-date-string'), undefined);
  assert.equal(parseDateToMs('9999-99-99'), undefined);
});

test('sortLuresByLastUpdatedAt: lastUpdatedAt の新しい順に並び、日付無効・無しは後ろに回る', () => {
  const lureNewest = createMockLure({ id: '1', slug: '1', lastUpdatedAt: '2026-12-24T10:00:00Z' });
  const lureMiddle = createMockLure({ id: '2', slug: '2', lastUpdatedAt: '2026-12-20T00:00:00Z' });
  const lureOldest = createMockLure({ id: '3', slug: '3', lastUpdatedAt: '2026-01-01T00:00:00Z' });
  const lureNoDate = createMockLure({ id: '4', slug: '4', lastUpdatedAt: undefined });
  const lureEmptyDate = createMockLure({ id: '5', slug: '5', lastUpdatedAt: '' });
  const lureInvalidDate = createMockLure({ id: '6', slug: '6', lastUpdatedAt: 'not-a-date' });

  const input = [lureNoDate, lureOldest, lureInvalidDate, lureNewest, lureEmptyDate, lureMiddle];
  const sorted = sortLuresByLastUpdatedAt(input);

  // 上位3件は日付の新しい順
  assert.equal(sorted[0].id, '1');
  assert.equal(sorted[1].id, '2');
  assert.equal(sorted[2].id, '3');

  // 後半3件は日付が無い・無効なもの
  const trailingIds = sorted.slice(3).map((l) => l.id);
  assert.deepEqual(trailingIds, ['4', '6', '5']);
});

test('getRecentLures: 件数制限 (limit) と引数の柔軟性', () => {
  const lures = [
    createMockLure({ id: '1', lastUpdatedAt: '2026-12-24T00:00:00Z' }),
    createMockLure({ id: '2', lastUpdatedAt: '2026-12-23T00:00:00Z' }),
    createMockLure({ id: '3', lastUpdatedAt: '2026-12-22T00:00:00Z' }),
    createMockLure({ id: '4', lastUpdatedAt: '2026-12-21T00:00:00Z' }),
  ];

  // lures を渡して limit 2
  const top2 = getRecentLures(lures, 2);
  assert.equal(top2.length, 2);
  assert.equal(top2[0].id, '1');
  assert.equal(top2[1].id, '2');

  // lures のみ（デフォルト件数）
  const all = getRecentLures(lures);
  assert.equal(all.length, 4);

  // 引数なし（実データから取得）
  const fromRealData = getRecentLures(5);
  assert.ok(Array.isArray(fromRealData));
  assert.equal(fromRealData.length, 5);
});

test('escapeXml: XML 特殊文字が正しく実体参照へエスケープされる', () => {
  assert.equal(escapeXml('normal text'), 'normal text');
  assert.equal(escapeXml('スプーン & クランク'), 'スプーン &amp; クランク');
  assert.equal(escapeXml('<tag attr="val">'), '&lt;tag attr=&quot;val&quot;&gt;');
  assert.equal(escapeXml("Fish'n Lure"), 'Fish&apos;n Lure');
  assert.equal(
    escapeXml('<item title="A&B\'s test">'),
    '&lt;item title=&quot;A&amp;B&apos;s test&quot;&gt;'
  );
});

test('buildLureRssFeed: 正しい RSS 2.0 XML を生成し、各項目とエスケープを検証する', () => {
  const lures = [
    createMockLure({
      slug: 'burst-1',
      name: 'Burst & Minnow',
      nameJa: 'バースト & ミノー',
      brandId: 'valkein',
      lastUpdatedAt: '2026-12-24T12:00:00.000Z',
    }),
    createMockLure({
      slug: 'miu-special',
      name: 'MIU <Special>',
      nameJa: 'ミュー "特製"',
      brandId: 'forest',
      lastUpdatedAt: undefined,
    }),
  ];

  const brandMap = new Map([
    ['valkein', 'ヴァルケイン & パートナーズ'],
    ['forest', 'フォレスト <Forest>'],
  ]);

  const xml = buildLureRssFeed(lures, brandMap, {
    siteUrl: 'https://areatrout.jp',
    title: 'テスト新着フィード',
    description: 'テスト用フィード説明',
  });

  // XML 宣言とルート要素
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">'));
  assert.ok(xml.includes('<title>テスト新着フィード</title>'));
  assert.ok(xml.includes('<description>テスト用フィード説明</description>'));
  assert.ok(xml.includes('<atom:link href="https://areatrout.jp/feed.xml" rel="self" type="application/rss+xml" />'));

  // 1つ目の item 検証（特殊文字のエスケープと pubDate）
  assert.ok(xml.includes('<title>ヴァルケイン &amp; パートナーズ バースト &amp; ミノー</title>'));
  assert.ok(xml.includes('<link>https://areatrout.jp/lures/burst-1/</link>'));
  assert.ok(xml.includes('<guid isPermaLink="true">https://areatrout.jp/lures/burst-1/</guid>'));
  assert.ok(xml.includes('<pubDate>Thu, 24 Dec 2026 12:00:00 GMT</pubDate>'));
  assert.ok(xml.includes('&amp;'));

  // 2つ目の item 検証（< > " のエスケープと pubDate なし）
  assert.ok(xml.includes('&lt;Forest&gt;'));
  assert.ok(xml.includes('&quot;特製&quot;'));
  assert.ok(xml.includes('<link>https://areatrout.jp/lures/miu-special/</link>'));

  // 2つ目のアイテム部分に <pubDate> が含まれないこと
  const miuItem = xml.slice(xml.indexOf('miu-special'));
  assert.ok(!miuItem.includes('<pubDate>'));
});
