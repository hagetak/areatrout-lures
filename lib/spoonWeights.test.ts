import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getAllBrands, getAllLures } from './data';
import {
  getAllSpoons,
  buildSpoonWeightChartData,
  groupSpoonsByWeightRange,
  isVariationInWeightRange,
  getSimilarWeightSpoons,
  SPOON_WEIGHT_RANGES,
} from './spoonWeights';

describe('lib/spoonWeights.ts', () => {
  const allLures = getAllLures();
  const allBrands = getAllBrands();

  test('getAllSpoons: 全スプーン（23件）のみを抽出し、他カテゴリは含まない', () => {
    const spoons = getAllSpoons(allLures);
    assert.equal(spoons.length, 23, 'スプーンは23件であること');
    for (const spoon of spoons) {
      assert.equal(spoon.category, 'spoon', `${spoon.slug} は spoon カテゴリであること`);
    }
  });

  test('buildSpoonWeightChartData: 全スプーン（23件）・全サイズ（75サイズ）が漏れなく載る（完了条件）', () => {
    const chartData = buildSpoonWeightChartData(allLures, allBrands);
    assert.equal(chartData.totalSpoons, 23, 'チャート対象スプーンは23件');
    assert.equal(chartData.totalVariations, 75, 'チャート対象サイズは全75サイズ');

    // プロットポイントの合計が全サイズと一致すること
    const allPlotPoints = chartData.brands.flatMap((b) => b.points);
    assert.equal(allPlotPoints.length, 75, 'プロットポイントの総数が75件であること');

    // 0.4g 〜 3.8g の範囲に収まり、最小・最大が存在すること
    const weights = allPlotPoints.map((p) => p.weightG);
    const minWeight = Math.min(...weights);
    const maxWeight = Math.max(...weights);
    assert.equal(minWeight, 0.4, '最小ウエイトは0.4g');
    assert.equal(maxWeight, 3.8, '最大ウエイトは3.8g');

    // メーカーごとに1行（7メーカー）であること
    assert.equal(chartData.brands.length, 7, 'スプーン展開メーカーは7社');

    // 各点にslug・名称・重さ・オフセットが存在すること
    for (const pt of allPlotPoints) {
      assert.ok(pt.lureSlug, 'lureSlugが存在すること');
      assert.ok(pt.lureName, 'lureNameが存在すること');
      assert.ok(typeof pt.weightG === 'number' && pt.weightG > 0, '正のweightGが存在すること');
      assert.ok(typeof pt.offsetY === 'number', 'offsetYが数値であること');
    }
  });

  test('isVariationInWeightRange: 境界値を含め正しく判定される', () => {
    // 〜0.8g
    assert.equal(isVariationInWeightRange(0.4, undefined, 0.8), true);
    assert.equal(isVariationInWeightRange(0.8, undefined, 0.8), true);
    assert.equal(isVariationInWeightRange(0.9, undefined, 0.8), false);

    // 0.8〜1.2g
    assert.equal(isVariationInWeightRange(0.7, 0.8, 1.2), false);
    assert.equal(isVariationInWeightRange(0.8, 0.8, 1.2), true);
    assert.equal(isVariationInWeightRange(1.0, 0.8, 1.2), true);
    assert.equal(isVariationInWeightRange(1.2, 0.8, 1.2), true);
    assert.equal(isVariationInWeightRange(1.3, 0.8, 1.2), false);

    // 1.2〜1.8g
    assert.equal(isVariationInWeightRange(1.2, 1.2, 1.8), true);
    assert.equal(isVariationInWeightRange(1.5, 1.2, 1.8), true);
    assert.equal(isVariationInWeightRange(1.8, 1.2, 1.8), true);

    // 1.8〜2.5g
    assert.equal(isVariationInWeightRange(1.8, 1.8, 2.5), true);
    assert.equal(isVariationInWeightRange(2.0, 1.8, 2.5), true);
    assert.equal(isVariationInWeightRange(2.5, 1.8, 2.5), true);

    // 2.5g〜
    assert.equal(isVariationInWeightRange(2.4, 2.5, undefined), false);
    assert.equal(isVariationInWeightRange(2.5, 2.5, undefined), true);
    assert.equal(isVariationInWeightRange(3.8, 2.5, undefined), true);
  });

  test('groupSpoonsByWeightRange: 5つの重さ帯すべてにスプーンが分類される', () => {
    const groups = groupSpoonsByWeightRange(allLures, allBrands);
    assert.equal(groups.length, SPOON_WEIGHT_RANGES.length, '5つの重さ帯グループが存在すること');

    for (const group of groups) {
      assert.ok(group.items.length > 0, `重さ帯 ${group.definition.label} に1件以上のスプーンがあること`);
      for (const item of group.items) {
        assert.ok(item.matchedVariations.length > 0, '合致したバリエーションが1件以上あること');
        for (const v of item.matchedVariations) {
          assert.equal(
            isVariationInWeightRange(v.weightG, group.definition.minWeight, group.definition.maxWeight),
            true,
            `${item.lure.name} の ${v.weightG}g は ${group.definition.label} の範囲内であること`
          );
        }
      }
    }
  });

  test('getSimilarWeightSpoons: スプーン詳細で±0.2gの他社スプーンを最大6件取得する', () => {
    const spoons = getAllSpoons(allLures);
    // 例として Forest PAL (1.6g, 2.5g, 3.8g) をテスト
    const pal = spoons.find((s) => s.slug === 'forest-pal')!;
    assert.ok(pal, 'Forest PALが存在すること');

    const similar = getSimilarWeightSpoons(pal, allLures, allBrands, 6);
    assert.ok(similar.length > 0, '類似スプーンが見つかること');
    assert.ok(similar.length <= 6, '最大6件であること');

    for (const sim of similar) {
      // 他社であること
      assert.notEqual(sim.lure.brandId, pal.brandId, '自社（Forest）は含まれないこと');
      // スプーンであること
      assert.equal(sim.lure.category, 'spoon', '他社スプーンのみであること');
      // 自分自身でないこと
      assert.notEqual(sim.lure.slug, pal.slug, '自分自身は含まれないこと');
      // ±0.2g 以内のバリエーションが存在すること
      assert.ok(sim.matchedVariations.length > 0, '合致バリエーションがあること');
      for (const mv of sim.matchedVariations) {
        const hasCloseWeight = pal.variations.some(
          (pv) => Math.abs(pv.weightG - mv.weightG) <= 0.2001
        );
        assert.ok(hasCloseWeight, `${mv.weightG}g は PAL のいずれかのウエイトと±0.2g以内であること`);
      }
    }

    // スプーン以外のルアーを渡した場合は空配列
    const nonSpoon = allLures.find((l) => l.category !== 'spoon')!;
    assert.deepEqual(getSimilarWeightSpoons(nonSpoon, allLures, allBrands), []);
  });
});
