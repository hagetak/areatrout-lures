import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, findScenario } from './scenarios';
import { ALL_CATEGORIES, ALL_RETRIEVE_STYLES, ALL_SWIM_RANGES, LENGTH_DEFAULT, WEIGHT_DEFAULT, filterAndSortLures } from './lureFilter';
import { getAllBrands, getAllLures } from './data';
import { toLureListItems } from './listData';

describe('シチュエーションのプリセット', () => {
  test('id は一意で、種別・泳層・自重は比較ツールの選択肢の範囲内', () => {
    const ids = SCENARIOS.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of SCENARIOS) {
      for (const c of s.categories ?? []) assert.ok(ALL_CATEGORIES.includes(c), `${s.id}: ${c}`);
      for (const r of s.swimRanges ?? []) assert.ok(ALL_SWIM_RANGES.includes(r), `${s.id}: ${r}`);
      for (const r of s.retrieveStyles ?? []) assert.ok(ALL_RETRIEVE_STYLES.includes(r), `${s.id}: ${r}`);
      if (s.weightRange) {
        assert.ok(s.weightRange.begin >= WEIGHT_DEFAULT.begin && s.weightRange.end <= WEIGHT_DEFAULT.end, s.id);
        assert.ok(s.weightRange.begin < s.weightRange.end, s.id);
      }
      assert.ok(s.description.length > 0);
    }
    assert.equal(findScenario('nope'), undefined);
  });

  test('いまの収録データで、どのプリセットも1件以上ヒットする', () => {
    const brands = getAllBrands();
    const lures = toLureListItems(getAllLures(), brands);
    const priceMap = new Map(brands.map((b) => [b.id, b.priceRange]));
    for (const s of SCENARIOS) {
      const res = filterAndSortLures(lures, priceMap, {
        selectedBrands: brands.map((b) => b.id),
        allBrandsCount: brands.length,
        selectedBuoyancies: ['floating', 'suspending', 'slow-sinking', 'sinking', 'heavy-sinking'],
        selectedMaterials: ['metal', 'plastic', 'balsa', 'wood', 'resin'],
        selectedCategories: s.categories ?? ALL_CATEGORIES,
        selectedTargetFish: [],
        selectedSwimRanges: s.swimRanges ?? [],
        selectedRetrieveStyles: s.retrieveStyles ?? [],
        selectedPriceRanges: ['entry', 'mid', 'high', 'premium'],
        selectedReleaseYears: [],
        minReleaseYear: null,
        maxReleaseYear: null,
        selectedTags: [],
        lengthRange: LENGTH_DEFAULT,
        weightRange: s.weightRange ?? WEIGHT_DEFAULT,
        sortBy: 'recommended',
        today: new Date('2026-12-23T00:00:00Z'),
      });
      // 入口として使えるよう、どのシチュエーションも 3 件以上は候補が出ること
      assert.ok(res.length >= 3, `${s.id} が ${res.length} 件`);
    }
  });
});
