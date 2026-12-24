import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_SCENARIO_LURES,
  SCENARIOS,
  findScenario,
  getLuresForScenario,
  getScenariosWithMinLures,
  groupScenarioLuresByCategory,
} from './scenarios';
import { ALL_CATEGORIES, ALL_RETRIEVE_STYLES, ALL_SWIM_RANGES, WEIGHT_DEFAULT } from './lureFilter';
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

  test('いまの収録データで、どのプリセットも5件以上ヒットしページ生成対象になる', () => {
    const brands = getAllBrands();
    const lures = toLureListItems(getAllLures(), brands);

    for (const s of SCENARIOS) {
      const res = getLuresForScenario(s, lures, brands);
      assert.ok(
        res.length >= MIN_SCENARIO_LURES,
        `${s.id} が ${res.length} 件（最小要件: ${MIN_SCENARIO_LURES}件）`
      );
    }

    const available = getScenariosWithMinLures(lures, brands, MIN_SCENARIO_LURES);
    assert.equal(available.length, SCENARIOS.length);

    // 閾値を大きくした場合は該当しないシナリオが除外されること
    const impossible = getScenariosWithMinLures(lures, brands, 9999);
    assert.equal(impossible.length, 0);
  });

  test('groupScenarioLuresByCategory で種類ごとに正しく分類される', () => {
    const brands = getAllBrands();
    const lures = toLureListItems(getAllLures(), brands);

    for (const s of SCENARIOS) {
      const matchedLures = getLuresForScenario(s, lures, brands);
      const groups = groupScenarioLuresByCategory(matchedLures);

      // グループ内の全ルアーの合計件数が一致すること
      const totalInGroups = groups.reduce((acc, g) => acc + g.lures.length, 0);
      assert.equal(totalInGroups, matchedLures.length, `${s.id} のグループ合計件数不一致`);

      // 各グループのカテゴリが重複せず、ラベルが存在すること
      const categories = groups.map((g) => g.category);
      assert.equal(new Set(categories).size, categories.length);
      for (const g of groups) {
        assert.ok(g.categoryLabel.length > 0);
        assert.ok(g.lures.length > 0);
        for (const l of g.lures) {
          assert.equal(l.category, g.category);
        }
      }
    }
  });
});
