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

  test('getAllSpoons: 全スプーンのみを抽出し、他カテゴリは含まない', () => {
    const expectedSpoons = allLures.filter((l) => l.category === 'spoon');
    const spoons = getAllSpoons(allLures);
    assert.ok(spoons.length > 0, 'スプーンが1件以上存在すること');
    assert.equal(spoons.length, expectedSpoons.length, '全スプーンが漏れなく抽出されること');
    for (const spoon of spoons) {
      assert.equal(spoon.category, 'spoon', `${spoon.slug} は spoon カテゴリであること`);
    }
  });

  test('buildSpoonWeightChartData: 全スプーン・全サイズが漏れなく載る', () => {
    const expectedSpoons = allLures.filter((l) => l.category === 'spoon');
    const expectedWeights = expectedSpoons.flatMap((s) =>
      (s.variations || [])
        .map((v) => v.weightG)
        .filter((w): w is number => typeof w === 'number' && !Number.isNaN(w))
    );
    const expectedBrandCount = new Set(expectedSpoons.map((s) => s.brandId)).size;

    const chartData = buildSpoonWeightChartData(allLures, allBrands);
    assert.equal(chartData.totalSpoons, expectedSpoons.length, 'チャート対象スプーン数が全スプーン数と一致すること');
    assert.equal(chartData.totalVariations, expectedWeights.length, 'チャート対象サイズ数が全サイズ数と一致すること');

    // プロットポイントの合計が全サイズと一致すること
    const allPlotPoints = chartData.brands.flatMap((b) => b.points);
    assert.equal(allPlotPoints.length, expectedWeights.length, 'プロットポイントの総数が全サイズ数と一致すること');

    // 最小・最大ウエイトが実データと一致し、チャート軸の範囲内に収まること
    const weights = allPlotPoints.map((p) => p.weightG);
    const minWeight = Math.min(...weights);
    const maxWeight = Math.max(...weights);
    assert.equal(minWeight, Math.min(...expectedWeights), '最小ウエイトが実データと一致すること');
    assert.equal(maxWeight, Math.max(...expectedWeights), '最大ウエイトが実データと一致すること');
    assert.ok(minWeight >= chartData.minWeight, '最小ウエイトがチャート下限以上であること');
    assert.ok(maxWeight <= chartData.maxWeight, '最大ウエイトがチャート上限以下であること');

    // メーカーごとに1行であること
    assert.equal(chartData.brands.length, expectedBrandCount, 'スプーン展開メーカー数と行数が一致すること');

    // 各点にslug・名称・重さ・オフセットが存在すること
    for (const pt of allPlotPoints) {
      assert.ok(pt.lureSlug, 'lureSlugが存在すること');
      assert.ok(pt.lureName, 'lureNameが存在すること');
      assert.ok(typeof pt.weightG === 'number' && pt.weightG > 0, '正のweightGが存在すること');
      assert.ok(typeof pt.offsetY === 'number', 'offsetYが数値であること');
    }
  });

  test('buildSpoonWeightChartData: 4.0gを超えるスプーンがある場合は軸の上限が自動拡張される', () => {
    const heavySpoon = {
      ...allLures.find((l) => l.category === 'spoon')!,
      id: 'heavy-test-spoon',
      slug: 'heavy-test-spoon',
      variations: [{ name: '5.2g', weightG: 5.2 }],
    };
    const chartData = buildSpoonWeightChartData([heavySpoon], allBrands);
    assert.equal(chartData.maxWeight, 5.5, '5.2gのスプーンに対して上限が5.5gに拡張されること');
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
