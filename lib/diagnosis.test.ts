import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIAGNOSIS_ACTIVITIES,
  DIAGNOSIS_DEPTHS,
  DIAGNOSIS_LURE_TYPES,
  DIAGNOSIS_SEASONS,
  type DiagnosisAnswers,
  buildDiagnosisShareUrl,
  buildSearchHandoffUrl,
  diagnoseTopLures,
  isDiagnosisComplete,
  parseDiagnosisAnswersFromSearchParams,
  scoreLureForDiagnosis,
} from './diagnosis';
import type { LureListItem } from './listData';
import { getAllBrands, getAllLures } from './data';
import { toLureListItems } from './listData';

function createMockLure(overrides: Partial<LureListItem> = {}): LureListItem {
  return {
    id: 'mock-lure',
    slug: 'mock-lure',
    name: 'Mock Lure',
    nameJa: 'モックルアー',
    brandId: 'mock-brand',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    swimRange: ['mid'],
    hookType: 'single',
    releaseYear: 2022,
    variations: [{ name: '1.5g', weightG: 1.5, lengthMm: 25 }],
    tags: ['定番'],
    ...overrides,
  };
}

describe('scoreLureForDiagnosis', () => {
  test('初期スコアは50で、マッチした条件に応じて加点される', () => {
    const lure = createMockLure({ tags: [] });
    const res = scoreLureForDiagnosis(lure, {});
    assert.equal(res.score, 50);
    assert.ok(res.reason.includes('安定した実績を持つモデル'));
  });

  test('放流直後（stocking）: スプーンに+30、放流狙いタグに+20加点され、理由文に反映される', () => {
    const spoon = createMockLure({
      category: 'spoon',
      tags: ['放流狙い'],
    });
    const res = scoreLureForDiagnosis(spoon, { activity: 'stocking' });

    // 50 (base) + 30 (spoon) + 20 (tag) = 100
    assert.equal(res.score, 100);
    assert.ok(res.matchedTraits.includes('放流対応'));
    assert.ok(res.headline.includes('【放流対応】'));
    assert.ok(res.reason.includes('放流直後の高活性な魚を素早く呼び寄せるアピール力'));
    assert.ok(res.reason.includes('スプーンのシンキング'));
  });

  test('渋い状況（tough）: スレ対策タグで+25、1g未満で+15加点され、理由文に反映される', () => {
    const microSpoon = createMockLure({
      category: 'spoon',
      tags: ['スレ対策'],
      variations: [{ name: '0.8g', weightG: 0.8, lengthMm: 18 }],
    });
    const res = scoreLureForDiagnosis(microSpoon, { activity: 'tough' });

    // 50 (base) + 25 (スレ対策) + 15 (<1.0g) = 90
    assert.equal(res.score, 90);
    assert.ok(res.matchedTraits.includes('シブい状況に強い'));
    assert.ok(res.headline.includes('【シブい状況に強い】'));
    assert.ok(res.reason.includes('プレッシャーの高い状況でも見切られない繊細な動き'));
  });

  test('デッドスロー対応タグも渋い状況で加点される', () => {
    const slowCrank = createMockLure({
      category: 'crank',
      tags: ['デッドスロー対応'],
      variations: [{ name: '1.8g', weightG: 1.8, lengthMm: 32 }],
    });
    const res = scoreLureForDiagnosis(slowCrank, { activity: 'tough' });
    // 50 + 25 = 75
    assert.equal(res.score, 75);
    assert.ok(res.matchedTraits.includes('シブい状況に強い'));
  });

  test('表層（surface）: topwater または swimRange: surface で+35加点', () => {
    const surfaceCrank = createMockLure({
      category: 'crank',
      swimRange: ['surface'],
      tags: [],
    });
    const res = scoreLureForDiagnosis(surfaceCrank, { depth: 'surface' });
    // 50 + 35 = 85
    assert.equal(res.score, 85);
    assert.ok(res.matchedTraits.includes('表層攻略'));
    assert.ok(res.reason.includes('水面を意識した魚に効果的なレンジ設定'));
  });

  test('ボトム（bottom）: bottomカテゴリまたはswimRange: bottomで+35加点、バイブレーションはさらに+20', () => {
    const vib = createMockLure({
      category: 'vibration',
      swimRange: ['bottom'],
      tags: [],
    });
    const res = scoreLureForDiagnosis(vib, { depth: 'bottom' });
    // 50 + 35 (bottom range) + 20 (vibration) = 105
    assert.equal(res.score, 105);
    assert.ok(res.matchedTraits.includes('ボトム攻略'));
    assert.ok(res.reason.includes('底に張り付いた魚の目の前を通せる潜行能力'));
  });

  test('ルアーの種類好み（lureType）による加点（+20）', () => {
    const spoon = createMockLure({ category: 'spoon', tags: [] });
    const crank = createMockLure({ category: 'crank', tags: [] });
    const minnow = createMockLure({ category: 'minnow', tags: [] });
    const vib = createMockLure({ category: 'vibration', tags: [] });

    assert.equal(scoreLureForDiagnosis(spoon, { lureType: 'spoon' }).score, 70);
    assert.equal(scoreLureForDiagnosis(crank, { lureType: 'crank' }).score, 70);
    assert.equal(scoreLureForDiagnosis(minnow, { lureType: 'minnow-vib' }).score, 70);
    assert.equal(scoreLureForDiagnosis(vib, { lureType: 'minnow-vib' }).score, 70);
  });

  test('冬（winter）: ボトム・バイブレーションに+20加点され、冬向け理由文が付く', () => {
    const bottomLure = createMockLure({
      category: 'bottom',
      swimRange: ['bottom'],
      tags: [],
    });
    const res = scoreLureForDiagnosis(bottomLure, { season: 'winter' });
    // 50 + 20 = 70
    assert.equal(res.score, 70);
    assert.ok(res.reason.includes('冬の定番であるボトムでのリアクション釣りに最適'));
  });

  test('定番タグ（+10）、初心者おすすめタグ（+5）で加点される', () => {
    const lure = createMockLure({ tags: ['定番', '初心者おすすめ'] });
    const res = scoreLureForDiagnosis(lure, {});
    // 50 + 10 + 5 = 65
    assert.equal(res.score, 65);
    assert.ok(res.matchedTraits.includes('定番の一品'));
  });
});

describe('diagnoseTopLures - 並び順と診断結果', () => {
  test('放流直後×表層 → スプーンが上位に選出される', () => {
    const lures: LureListItem[] = [
      createMockLure({ id: 'crank-1', name: 'クランク', category: 'crank', swimRange: ['mid'], tags: [] }),
      createMockLure({ id: 'spoon-stocking', name: '放流スプーン', category: 'spoon', swimRange: ['surface'], tags: ['放流狙い'] }),
      createMockLure({ id: 'bottom-1', name: 'ボトムプラグ', category: 'bottom', swimRange: ['bottom'], tags: [] }),
    ];

    const results = diagnoseTopLures(lures, {
      activity: 'stocking',
      depth: 'surface',
      lureType: 'spoon',
    });

    assert.equal(results.length, 3);
    assert.equal(results[0].lure.id, 'spoon-stocking');
    assert.equal(results[0].lure.category, 'spoon');
    assert.equal(results[0].rank, 1);
  });

  test('渋い×ボトム → ボトムプラグ・バイブレーションが上位に選出される', () => {
    const lures: LureListItem[] = [
      createMockLure({ id: 'spoon-1', name: 'アピールスプーン', category: 'spoon', swimRange: ['surface'], tags: ['放流狙い'] }),
      createMockLure({ id: 'crank-1', name: '表層クランク', category: 'crank', swimRange: ['surface'], tags: [] }),
      createMockLure({ id: 'vib-bottom', name: 'メタルバイブ', category: 'vibration', swimRange: ['bottom'], tags: ['スレ対策'] }),
      createMockLure({ id: 'bottom-plug', name: 'ボトムプラグ', category: 'bottom', swimRange: ['bottom'], tags: ['スレ対策'] }),
    ];

    const results = diagnoseTopLures(lures, {
      activity: 'tough',
      depth: 'bottom',
      lureType: 'minnow-vib',
      season: 'winter',
    });

    // 1位と2位はボトム・バイブレーション系になること
    assert.ok(['vibration', 'bottom'].includes(results[0].lure.category));
    assert.ok(['vibration', 'bottom'].includes(results[1].lure.category));
  });

  test('結果の3本が同じ種類だけにならず、偏る場合は2本目以降に別の種類が混ざる', () => {
    // スプーンが4つ高得点、クランクが次点のケース
    const lures: LureListItem[] = [
      createMockLure({ id: 'spoon-1', name: 'スプーン1', category: 'spoon', tags: ['定番'] }),
      createMockLure({ id: 'spoon-2', name: 'スプーン2', category: 'spoon', tags: ['定番'] }),
      createMockLure({ id: 'spoon-3', name: 'スプーン3', category: 'spoon', tags: ['定番'] }),
      createMockLure({ id: 'spoon-4', name: 'スプーン4', category: 'spoon', tags: ['定番'] }),
      createMockLure({ id: 'crank-1', name: 'クランク1', category: 'crank', tags: [] }),
    ];

    const results = diagnoseTopLures(lures, { lureType: 'spoon' }, 3);

    assert.equal(results.length, 3);
    const categories = results.map((r) => r.lure.category);
    const uniqueCategories = new Set(categories);

    // 3本すべてが同じ種類にならない（2種類以上含まれる）
    assert.ok(uniqueCategories.size >= 2, `同一カテゴリのみに偏っている: ${categories.join(', ')}`);
    // 2本目以降（ここでは3本目）にクランクが混ざること
    assert.ok(categories.includes('crank'));
    // 順位（rank）が 1, 2, 3 と連番であること
    assert.deepEqual(results.map((r) => r.rank), [1, 2, 3]);
  });

  test('候補の種類が1つしかない場合はフォールバックして全枠が埋まる', () => {
    const lures: LureListItem[] = [
      createMockLure({ id: 'spoon-1', name: 'スプーン1', category: 'spoon' }),
      createMockLure({ id: 'spoon-2', name: 'スプーン2', category: 'spoon' }),
      createMockLure({ id: 'spoon-3', name: 'スプーン3', category: 'spoon' }),
    ];

    const results = diagnoseTopLures(lures, {}, 3);
    assert.equal(results.length, 3);
    assert.deepEqual(results.map((r) => r.rank), [1, 2, 3]);
  });

  test('実際のルアーデータで、全108パターンの診断結果で3本が同じ種類だけに偏らない', () => {
    const brands = getAllBrands();
    const lures = toLureListItems(getAllLures(), brands);

    for (const season of DIAGNOSIS_SEASONS) {
      for (const activity of DIAGNOSIS_ACTIVITIES) {
        for (const depth of DIAGNOSIS_DEPTHS) {
          for (const lureType of DIAGNOSIS_LURE_TYPES) {
            const answers: DiagnosisAnswers = {
              season: season.value,
              activity: activity.value,
              depth: depth.value,
              lureType: lureType.value,
            };
            const results = diagnoseTopLures(lures, answers, 3);
            assert.equal(results.length, 3);

            const categories = results.map((r) => r.lure.category);
            const uniqueCategories = new Set(categories);

            assert.ok(
              uniqueCategories.size >= 2,
              `全件同一種類に偏っている: ${JSON.stringify(answers)} -> ${categories.join(', ')}`
            );
          }
        }
      }
    }
  });

  test('実データでの放流直後×表層でスプーンが1位になる', () => {
    const brands = getAllBrands();
    const lures = toLureListItems(getAllLures(), brands);
    const results = diagnoseTopLures(lures, {
      season: 'spring',
      activity: 'stocking',
      depth: 'surface',
      lureType: 'spoon',
    });
    assert.equal(results[0].lure.category, 'spoon');
  });

  test('実データでの渋い×ボトムでボトム系またはバイブレーションが1位になる', () => {
    const brands = getAllBrands();
    const lures = toLureListItems(getAllLures(), brands);
    const results = diagnoseTopLures(lures, {
      season: 'winter',
      activity: 'tough',
      depth: 'bottom',
      lureType: 'minnow-vib',
    });
    assert.ok(['vibration', 'bottom'].includes(results[0].lure.category));
  });
});

describe('共有URL（buildDiagnosisShareUrl / parseDiagnosisAnswersFromSearchParams）', () => {
  test('共有URLの書き出しと読み込みが一致する（全項目）', () => {
    const answers: DiagnosisAnswers = {
      season: 'spring',
      activity: 'stocking',
      depth: 'surface',
      lureType: 'spoon',
    };

    const url = buildDiagnosisShareUrl(answers);
    const searchParams = new URL(url, 'http://localhost').searchParams;
    const parsed = parseDiagnosisAnswersFromSearchParams(searchParams);

    assert.deepEqual(parsed, answers);
  });

  test('一部の項目だけ回答している場合も書き出しと読み込みが一致する', () => {
    const partialAnswers: DiagnosisAnswers = {
      season: 'winter',
      depth: 'bottom',
    };

    const url = buildDiagnosisShareUrl(partialAnswers);
    const searchParams = new URL(url, 'http://localhost').searchParams;
    const parsed = parseDiagnosisAnswersFromSearchParams(searchParams);

    assert.equal(parsed.season, 'winter');
    assert.equal(parsed.depth, 'bottom');
    assert.equal(parsed.activity, undefined);
    assert.equal(parsed.lureType, undefined);
  });

  test('未回答（空）のときはクエリなしでベースパスを返す', () => {
    assert.equal(buildDiagnosisShareUrl({}), '/diagnosis/');
  });

  test('ベースパスのカスタマイズが反映される', () => {
    const url = buildDiagnosisShareUrl({ season: 'summer' }, '/custom-path/');
    assert.ok(url.startsWith('/custom-path/?'));
  });
});

describe('isDiagnosisComplete', () => {
  test('4問すべてに回答があるときのみ true', () => {
    assert.equal(
      isDiagnosisComplete({
        season: 'spring',
        activity: 'active',
        depth: 'mid',
        lureType: 'crank',
      }),
      true
    );

    assert.equal(
      isDiagnosisComplete({
        season: 'spring',
        activity: 'active',
        depth: 'mid',
      }),
      false
    );

    assert.equal(isDiagnosisComplete({}), false);
  });
});

describe('buildSearchHandoffUrl', () => {
  test('回答条件が比較ツールの検索URLパラメータに反映される', () => {
    const url = buildSearchHandoffUrl({
      depth: 'surface',
      activity: 'stocking',
    });
    assert.ok(url.includes('swimRange=surface'));
    assert.ok(url.includes('tag=%E6%94%BE%E6%B5%81%E7%8B%99%E3%81%84'));
    assert.ok(url.endsWith('#comparison-tool'));
  });

  test('条件がない場合は /#comparison-tool を返す', () => {
    assert.equal(buildSearchHandoffUrl({}), '/#comparison-tool');
  });
});

describe('選択肢定数の整合性', () => {
  test('季節・活性・水深・ルアータイプの選択肢が定義されている', () => {
    assert.equal(DIAGNOSIS_SEASONS.length, 4);
    assert.equal(DIAGNOSIS_ACTIVITIES.length, 3);
    assert.equal(DIAGNOSIS_DEPTHS.length, 3);
    assert.equal(DIAGNOSIS_LURE_TYPES.length, 3);

    for (const opt of [...DIAGNOSIS_SEASONS, ...DIAGNOSIS_ACTIVITIES, ...DIAGNOSIS_DEPTHS, ...DIAGNOSIS_LURE_TYPES]) {
      assert.ok(opt.value.length > 0);
      assert.ok(opt.label.length > 0);
      assert.ok(opt.description.length > 0);
      assert.ok(opt.hint.length > 0);
    }
  });
});
