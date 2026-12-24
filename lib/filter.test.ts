import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { getAllLures, getAllBrands } from './data';
import {
  LURE_TAGS,
  NEW_RELEASE_TAG,
  STATIC_LURE_TAGS,
  type BuoyancyType,
  type Lure,
  type LureVariation,
} from './types';
import {
  formatReleaseDate,
  getEffectiveLureTags,
  getLureReleaseYear,
  getReleaseSortTimestamp,
  getReleaseYearCounts,
  getVariationBuoyancy,
  isNewReleaseLure,
  matchesReleaseYearFilter,
  normalizeReleaseDate,
  parseJstDateKey,
  parseReleaseDate,
} from './utils';

describe('Area trout lure filter accuracy and performance', () => {
  const allLures = getAllLures();
  const allBrands = getAllBrands();
  // 件数に依存する検証は、代表 2 件に絞って行う（収録データが増えても結果が変わらないように）
  // forest-s-cra: F / SS が混在するクランク、valkein-hi-burst: 全長公表のスプーン
  const sampleLures = allLures.filter((l) => l.slug === 'forest-s-cra' || l.slug === 'valkein-hi-burst');

  test('loads initial sample brands and representative area lures', () => {
    assert.ok(allBrands.length >= 2, 'Should have at least Forest and ValkeIN');
    assert.ok(allLures.length >= 2, 'Should have at least S-CRA and HI BURST');

    const slugs = new Set(allLures.map((l) => l.slug));
    assert.ok(slugs.has('forest-s-cra'), 'Should contain forest-s-cra');
    assert.ok(slugs.has('valkein-hi-burst'), 'Should contain valkein-hi-burst');
  });

  test('filters by lengthMm, weightG, and variation-level buoyancy accurately', () => {
    const minLen = 20;
    const maxLen = 30;
    const minWeight = 1.0;
    const maxWeight = 2.0;
    const targetBuoyancies = new Set<BuoyancyType>(['slow-sinking', 'sinking']);

    const matched: (Lure & { matchedVariations: LureVariation[] })[] = [];

    for (const lure of sampleLures) {
      const matchedVariations = lure.variations.filter((v) => {
        const b = getVariationBuoyancy(lure, v);
        return (
          targetBuoyancies.has(b) &&
          (v.lengthMm ?? 0) >= minLen &&
          (v.lengthMm ?? 0) <= maxLen &&
          v.weightG >= minWeight &&
          v.weightG <= maxWeight
        );
      });
      if (matchedVariations.length > 0) {
        matched.push({ ...lure, matchedVariations });
      }
    }

    assert.equal(matched.length, 2, 'Both S-CRA (21SS/25SS) and HI BURST should match');
    const scra = matched.find((l) => l.slug === 'forest-s-cra')!;
    assert.deepEqual(scra.matchedVariations.map((v) => v.name).sort(), ['21SS', '25SS'].sort());
    for (const lure of matched) {
      for (const v of lure.matchedVariations) {
        assert.ok((v.lengthMm ?? 0) >= minLen && (v.lengthMm ?? 0) <= maxLen);
        assert.ok(v.weightG >= minWeight && v.weightG <= maxWeight);
        assert.ok(targetBuoyancies.has(getVariationBuoyancy(lure, v)));
      }
    }
  });

  test('handles mixed buoyancy series (e.g. Forest S-CRA F vs SS)', () => {
    const byBuoyancy = (target: BuoyancyType) =>
      sampleLures
        .map((lure) => ({
          ...lure,
          matchedVariations: lure.variations.filter((v) => getVariationBuoyancy(lure, v) === target),
        }))
        .filter((l) => l.matchedVariations.length > 0);

    const floating = byBuoyancy('floating');
    assert.equal(floating.length, 1, 'Only S-CRA should match floating');
    assert.equal(floating[0].slug, 'forest-s-cra');
    assert.deepEqual(floating[0].matchedVariations.map((v) => v.name).sort(), ['21F', '25F', '30F'].sort());

    const slowSinking = byBuoyancy('slow-sinking');
    assert.deepEqual(slowSinking.map((l) => l.slug), ['forest-s-cra']);

    const sinking = byBuoyancy('sinking');
    assert.ok(sinking.some((l) => l.slug === 'valkein-hi-burst'));
  });

  test('validates STATIC_LURE_TAGS on JSON data and AND-based quick tag filtering', () => {
    const allowedStaticTags = new Set<string>(STATIC_LURE_TAGS);
    assert.equal(LURE_TAGS[0], NEW_RELEASE_TAG, 'LURE_TAGS should expose dynamic 新作 tag first');
    assert.ok(!allowedStaticTags.has(NEW_RELEASE_TAG), '新作 must never be a static JSON tag');

    for (const lure of allLures) {
      for (const tag of lure.tags || []) {
        assert.ok(allowedStaticTags.has(tag), `Unexpected static tag "${tag}" on lure ${lure.id}`);
      }
    }

    // Empty tag selection passes all lures
    const emptySelected: string[] = [];
    const defaultResults = allLures.filter(
      (l) => emptySelected.length === 0 || Boolean(l.tags && emptySelected.every((t) => l.tags!.includes(t)))
    );
    assert.equal(defaultResults.length, allLures.length);

    // Multi-tag AND filter
    const requiredTags = ['定番', '放流狙い'];
    const filtered = allLures.filter((l) =>
      Boolean(l.tags && requiredTags.every((t) => l.tags!.includes(t)))
    );
    assert.ok(filtered.some((l) => l.slug === 'valkein-hi-burst'));
  });

  test('normalizes, parses, and formats releaseDate and releaseYear accurately', () => {
    assert.deepEqual(normalizeReleaseDate('2026-3-5'), {
      releaseDate: '2026-03-05',
      releaseYear: 2026,
    });
    assert.deepEqual(normalizeReleaseDate('2026年3月15日'), {
      releaseDate: '2026-03-15',
      releaseYear: 2026,
    });
    assert.deepEqual(normalizeReleaseDate('2026/04'), {
      releaseDate: '2026-04',
      releaseYear: 2026,
    });
    assert.deepEqual(normalizeReleaseDate('2024年'), {
      releaseYear: 2024,
    });
    // Invalid calendar date (Feb 30) is rejected
    assert.deepEqual(normalizeReleaseDate('2026-02-30'), {});

    assert.deepEqual(parseReleaseDate('2026-03-15', 2026), {
      year: 2026,
      month: 3,
      day: 15,
      precision: 'day',
    });
    assert.deepEqual(parseReleaseDate('2026-03'), {
      year: 2026,
      month: 3,
      precision: 'month',
    });
    assert.deepEqual(parseReleaseDate(undefined, 2004), {
      year: 2004,
      precision: 'year',
    });

    assert.equal(formatReleaseDate('2026-03-15', 2026), '2026年3月15日');
    assert.equal(formatReleaseDate('2026-03'), '2026年3月');
    assert.equal(formatReleaseDate(undefined, 2004), '2004年');
    assert.equal(formatReleaseDate(undefined, undefined), null);
  });

  test('dynamically applies and expires the 新作 tag at the 1-year boundary', () => {
    const ref = parseJstDateKey('2026-12-08');

    // Day precision
    assert.equal(isNewReleaseLure({ releaseDate: '2026-09-01' }, ref), true);
    assert.equal(isNewReleaseLure({ releaseDate: '2025-12-08' }, ref), true, 'Exactly 1 year ago is included');
    assert.equal(isNewReleaseLure({ releaseDate: '2025-12-07' }, ref), false, '1 year + 1 day ago is expired');
    assert.equal(isNewReleaseLure({ releaseDate: '2027-02-01' }, ref), true, 'Upcoming release counts as 新作');

    // Month precision
    assert.equal(isNewReleaseLure({ releaseDate: '2025-12' }, ref), true, 'Same month 1 year ago stays 新作');
    assert.equal(isNewReleaseLure({ releaseDate: '2025-11' }, ref), false, '13 months ago is expired');

    // Year-only fallback
    assert.equal(isNewReleaseLure({ releaseYear: 2026 }, ref), true);
    assert.equal(isNewReleaseLure({ releaseYear: 2025 }, ref), false);
    assert.equal(isNewReleaseLure({}, ref), false);

    // Leap day reference date (2024-02-29 -> cutoff 2023-02-28)
    const leapRef = parseJstDateKey('2024-02-29');
    assert.equal(isNewReleaseLure({ releaseDate: '2023-02-28' }, leapRef), true);
    assert.equal(isNewReleaseLure({ releaseDate: '2023-02-27' }, leapRef), false);

    // Effective tag computation: dynamically prepends 新作 & strips stale static 新作
    assert.deepEqual(
      getEffectiveLureTags({ releaseDate: '2026-05-01', tags: ['激流対応'] }, ref),
      ['新作', '激流対応']
    );
    assert.deepEqual(
      getEffectiveLureTags({ releaseDate: '2020-05-01', tags: ['新作', '定番'] }, ref),
      ['定番'],
      'Stale static 新作 tag must be stripped once older than 1 year'
    );
  });

  test('computes release sort timestamps for newest-first sorting', () => {
    const items = [
      { id: 'unknown' },
      { id: 'year-2010', releaseYear: 2010 },
      { id: 'ym-2026-03', releaseDate: '2026-03', releaseYear: 2026 },
      { id: 'day-2026-03-15', releaseDate: '2026-03-15', releaseYear: 2026 },
      { id: 'year-2004', releaseYear: 2004 },
    ];
    const sorted = [...items].sort((a, b) => getReleaseSortTimestamp(b) - getReleaseSortTimestamp(a));
    assert.deepEqual(
      sorted.map((x) => x.id),
      ['day-2026-03-15', 'ym-2026-03', 'year-2010', 'year-2004', 'unknown']
    );
  });

  test('aggregates available release years and filters by exact years or year range', () => {
    const sample = [
      { id: 'l1', releaseDate: '2026-04-01' },
      { id: 'l2', releaseDate: '2026-02', releaseYear: 2026 },
      { id: 'l3', releaseYear: 2010 },
      { id: 'l4', releaseYear: 2004 },
      { id: 'l5' },
    ];

    assert.equal(getLureReleaseYear(sample[0]), 2026);
    assert.equal(getLureReleaseYear(sample[4]), null);

    assert.deepEqual(getReleaseYearCounts(sample), [
      { year: 2026, count: 2 },
      { year: 2010, count: 1 },
      { year: 2004, count: 1 },
    ]);

    // No year filter active: includes unknown release year
    assert.equal(
      sample.filter((l) => matchesReleaseYearFilter(l, [], null, null)).length,
      5
    );

    // Exact multi-year selection (OR match)
    assert.deepEqual(
      sample.filter((l) => matchesReleaseYearFilter(l, [2026, 2004], null, null)).map((l) => l.id),
      ['l1', 'l2', 'l4']
    );

    // Min year only (2010年以降)
    assert.deepEqual(
      sample.filter((l) => matchesReleaseYearFilter(l, [], 2010, null)).map((l) => l.id),
      ['l1', 'l2', 'l3']
    );

    // Max year only (2010年以前)
    assert.deepEqual(
      sample.filter((l) => matchesReleaseYearFilter(l, [], null, 2010)).map((l) => l.id),
      ['l3', 'l4']
    );

    // Bounded range (2004〜2010年)
    assert.deepEqual(
      sample.filter((l) => matchesReleaseYearFilter(l, [], 2004, 2010)).map((l) => l.id),
      ['l3', 'l4']
    );
  });

  test('runs 1,000 continuous filter cycles within budget (< 1000ms)', () => {
    const brandMap = new Map(allBrands.map((b) => [b.id, b.priceRange]));
    const start = performance.now();
    let hits = 0;

    for (let step = 0; step < 1000; step++) {
      const minLen = 35 + (step % 25);
      const maxLen = 60 + (step % 40);
      const minW = 2.0 + (step % 3);
      const maxW = 8.0 + (step % 5);

      for (const lure of allLures) {
        if (!brandMap.has(lure.brandId)) continue;
        for (const v of lure.variations) {
          if ((v.lengthMm ?? 0) >= minLen && (v.lengthMm ?? 0) <= maxLen && v.weightG >= minW && v.weightG <= maxW) {
            hits++;
            break;
          }
        }
      }
    }

    const duration = performance.now() - start;
    assert.ok(hits > 0);
    assert.ok(duration < 1000, `1,000 cycles took ${duration.toFixed(2)}ms (target < 1000ms)`);
  });
});

