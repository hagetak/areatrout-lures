import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Lure, LureVariation } from './types';
import {
  groupReleaseYearsByDecade,
  isReleaseYearFilterAvailable,
  RELEASE_YEAR_FILTER_MIN_RATIO,
  normalizeSiteUrl,
  formatLengthRange,
  formatWeightRange,
  getJstDateKey,
  getLureAllBuoyancies,
  getVariationBuoyancy,
  normalizeReleaseDate,
  parseJstDateKey,
} from './utils';

describe('getVariationBuoyancy / getLureAllBuoyancies', () => {
  const lure: Lure = {
    id: 'test-lure',
    brandId: 'test',
    name: 'Test',
    category: 'minnow',
    buoyancy: 'sinking',
    bodyMaterial: 'plastic',
    targetFish: ['yamame'],
    slug: 'test-lure',
    variations: [
      { name: '45S', lengthMm: 45, weightG: 4.0 },
      { name: '50F', lengthMm: 50, weightG: 2.8, buoyancy: 'floating' },
      { name: '50S', lengthMm: 50, weightG: 4.5, buoyancy: 'sinking' },
      { name: '50HS', lengthMm: 50, weightG: 5.5, buoyancy: 'heavy-sinking' },
    ],
  };

  test('バリエーション固有の浮力を優先し、未指定時はルアー代表浮力にフォールバックする', () => {
    assert.equal(getVariationBuoyancy(lure, lure.variations[0]), 'sinking');
    assert.equal(getVariationBuoyancy(lure, lure.variations[1]), 'floating');
    assert.equal(getVariationBuoyancy(lure, undefined), 'sinking');
  });

  test('シリーズ内の全浮力タイプを重複なしで返す', () => {
    assert.deepEqual(getLureAllBuoyancies(lure), ['sinking', 'floating', 'heavy-sinking']);
  });
});

describe('formatLengthRange / formatWeightRange', () => {
  test('空配列や非有限数のみのときは "-" を返す', () => {
    assert.equal(formatLengthRange([]), '-');
    assert.equal(formatWeightRange([]), '-');
    const invalid: LureVariation[] = [{ name: 'bad', lengthMm: Number.NaN, weightG: Number.POSITIVE_INFINITY }];
    assert.equal(formatLengthRange(invalid), '-');
    assert.equal(formatWeightRange(invalid), '-');
  });

  test('単一値と複数値のレンジ表記を正しく整形する', () => {
    const single: LureVariation[] = [{ name: '50S', lengthMm: 50, weightG: 4.5 }];
    assert.equal(formatLengthRange(single), '50mm');
    assert.equal(formatWeightRange(single), '4.5g');

    const multi: LureVariation[] = [
      { name: '45S', lengthMm: 45, weightG: 3.5 },
      { name: '63S', lengthMm: 63, weightG: 7 },
    ];
    assert.equal(formatLengthRange(multi), '45〜63mm');
    assert.equal(formatWeightRange(multi), '3.5〜7g');
  });
});

describe('getJstDateKey / parseJstDateKey', () => {
  test('UTC から JST（+9時間）への日付境界を正しく変換する', () => {
    // 2026-03-14 14:59:59 UTC === 2026-03-14 23:59:59 JST
    assert.equal(getJstDateKey(new Date('2026-03-14T14:59:59Z')), '2026-03-14');
    // 2026-03-14 15:00:00 UTC === 2026-03-15 00:00:00 JST
    assert.equal(getJstDateKey(new Date('2026-03-14T15:00:00Z')), '2026-03-15');
  });

  test('parseJstDateKey と getJstDateKey が往復一致する', () => {
    const parsed = parseJstDateKey('2026-08-05');
    assert.equal(parsed.toISOString(), '2026-08-05T03:00:00.000Z');
    assert.equal(getJstDateKey(parsed), '2026-08-05');
  });
});

describe('normalizeReleaseDate edge cases', () => {
  test('うるう年 2/29 は受理し、平年 2/29・範囲外年・不正文字列は拒否する', () => {
    assert.deepEqual(normalizeReleaseDate('2024-02-29'), {
      releaseDate: '2024-02-29',
      releaseYear: 2024,
    });
    assert.deepEqual(normalizeReleaseDate('2025-02-29'), {});
    assert.deepEqual(normalizeReleaseDate('1949-01-01'), {});
    assert.deepEqual(normalizeReleaseDate('2101-01'), {});
    assert.deepEqual(normalizeReleaseDate('2026.7.3'), {
      releaseDate: '2026-07-03',
      releaseYear: 2026,
    });
    assert.deepEqual(normalizeReleaseDate(''), {});
    assert.deepEqual(normalizeReleaseDate(undefined), {});
  });
});

test('normalizeSiteUrl adds https:// and strips trailing slashes', () => {
  assert.equal(normalizeSiteUrl('areatrout.jp'), 'https://areatrout.jp');
  assert.equal(normalizeSiteUrl('https://areatrout.jp/'), 'https://areatrout.jp');
  assert.equal(normalizeSiteUrl(' http://localhost:3000 '), 'http://localhost:3000');
  assert.equal(normalizeSiteUrl(undefined), 'https://areatrout.jp');
  assert.equal(normalizeSiteUrl(''), 'https://areatrout.jp');
});

describe('groupReleaseYearsByDecade / isReleaseYearFilterAvailable', () => {
  test('年代ごとにまとめ、新しい年代から並べる', () => {
    assert.deepEqual(
      groupReleaseYearsByDecade([
        { year: 2026, count: 8 },
        { year: 2024, count: 18 },
        { year: 2012, count: 6 },
        { year: 2004, count: 2 },
        { year: 1994, count: 3 },
        { year: 1965, count: 1 },
      ]),
      [
        { id: '2020s', label: '2020年代', totalCount: 26, years: [{ year: 2026, count: 8 }, { year: 2024, count: 18 }] },
        { id: '2010s', label: '2010年代', totalCount: 6, years: [{ year: 2012, count: 6 }] },
        { id: '2000s', label: '2000年代', totalCount: 2, years: [{ year: 2004, count: 2 }] },
        { id: 'pre-2000s', label: '1990年代以前', totalCount: 4, years: [{ year: 1994, count: 3 }, { year: 1965, count: 1 }] },
      ]
    );
    assert.deepEqual(groupReleaseYearsByDecade([]), []);
  });

  test('発売年のあるルアーが半分以上のときだけ true', () => {
    assert.equal(RELEASE_YEAR_FILTER_MIN_RATIO, 0.5);
    assert.equal(isReleaseYearFilterAvailable([]), false);
    assert.equal(isReleaseYearFilterAvailable([{ releaseYear: 2024 }, {}]), true);
    assert.equal(isReleaseYearFilterAvailable([{ releaseYear: 2024 }, {}, {}]), false);
    assert.equal(isReleaseYearFilterAvailable([{ releaseDate: '2024-03' }, {}]), true);
  });
});
