import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSpoonStarterSet,
  buildSpoonPlugStarterSet,
  buildStarterSets,
  hasPurchaseLink,
  buildSpoonReason,
  buildPlugReason,
  type AnyLure,
} from './starter';
import { getAllLures } from './data';

function createDummyLure(overrides: Partial<AnyLure> & { slug: string; category: AnyLure['category'] }): AnyLure {
  const { slug, category, ...rest } = overrides;
  return {
    id: slug,
    brandId: 'brand-a',
    name: slug,
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    swimRange: ['mid'],
    variations: [{ name: 'default', weightG: 1.5 }],
    tags: [],
    ...rest,
    slug,
    category,
  };
}

describe('lib/starter.ts', () => {
  describe('hasPurchaseLink', () => {
    test('amazonLink, rakutenLink, asin, rakutenItemCode のいずれかがあれば true を返す', () => {
      const lureWithAmz = createDummyLure({
        slug: 'lure-amz',
        category: 'spoon',
        variations: [{ name: '1.5g', weightG: 1.5, amazonLink: 'https://amazon.co.jp/dp/B000' }],
      });
      assert.equal(hasPurchaseLink(lureWithAmz), true);

      const lureWithAsin = createDummyLure({
        slug: 'lure-asin',
        category: 'spoon',
        variations: [{ name: '1.5g', weightG: 1.5, asin: 'B001234567' }],
      });
      assert.equal(hasPurchaseLink(lureWithAsin), true);

      const lureWithRak = createDummyLure({
        slug: 'lure-rak',
        category: 'spoon',
        variations: [{ name: '1.5g', weightG: 1.5, rakutenLink: 'https://rakuten.co.jp/item' }],
      });
      assert.equal(hasPurchaseLink(lureWithRak), true);

      const lureWithout = createDummyLure({
        slug: 'lure-none',
        category: 'spoon',
        variations: [{ name: '1.5g', weightG: 1.5 }],
      });
      assert.equal(hasPurchaseLink(lureWithout), false);
    });
  });

  describe('buildSpoonReason & buildPlugReason', () => {
    test('データから理由を組み立て、データに無い評価を含まない', () => {
      const spoon = createDummyLure({
        slug: 'spoon-1',
        category: 'spoon',
        tags: ['放流狙い'],
        swimRange: ['surface', 'shallow'],
      });
      const reason = buildSpoonReason(spoon, 2.0);
      assert.match(reason, /2\.0g 前後の重めのスプーン/);
      assert.match(reason, /放流直後の表層向け/);

      const plug = createDummyLure({
        slug: 'crank-1',
        category: 'crank',
        swimRange: ['surface'],
      });
      const plugReason = buildPlugReason(plug, 'surface');
      assert.match(plugReason, /表層.*クランク/);
    });
  });

  describe('buildSpoonStarterSet (ダミールアー)', () => {
    const dummySpoons: AnyLure[] = [
      createDummyLure({
        slug: 'spoon-heavy-a',
        category: 'spoon',
        brandId: 'brand-forest',
        variations: [{ name: '2.4g', weightG: 2.4 }],
      }),
      createDummyLure({
        slug: 'spoon-midheavy-b',
        category: 'spoon',
        brandId: 'brand-valkein',
        variations: [{ name: '1.8g', weightG: 1.8 }],
      }),
      createDummyLure({
        slug: 'spoon-standard-c',
        category: 'spoon',
        brandId: 'brand-smith',
        variations: [{ name: '1.5g', weightG: 1.5 }],
      }),
      createDummyLure({
        slug: 'spoon-light-d',
        category: 'spoon',
        brandId: 'brand-mukai',
        variations: [{ name: '1.0g', weightG: 1.0 }],
      }),
      createDummyLure({
        slug: 'spoon-micro-e',
        category: 'spoon',
        brandId: 'brand-nories',
        variations: [{ name: '0.6g', weightG: 0.6 }],
      }),
      createDummyLure({
        slug: 'spoon-extra-f',
        category: 'spoon',
        brandId: 'brand-forest',
        variations: [{ name: '1.4g', weightG: 1.4 }],
      }),
    ];

    test('セットの本数がちょうど5本であること', () => {
      const set = buildSpoonStarterSet(dummySpoons);
      assert.equal(set.id, 'spoon-5');
      assert.equal(set.items.length, 5, 'スプーンセットは5本であること');
      for (const item of set.items) {
        assert.equal(item.lure.category, 'spoon');
        assert.ok(item.reason.length > 0, '選定理由が存在すること');
      }
    });

    test('スプーンが自重の重い順に散らして並んでいること', () => {
      const set = buildSpoonStarterSet(dummySpoons);
      const weights = set.items.map((item) => item.targetWeightG ?? item.matchedVariation?.weightG ?? 0);
      assert.deepEqual(
        weights,
        [2.4, 1.8, 1.5, 1.0, 0.6],
        '自重が重い順に並んでいること'
      );
    });

    test('同じ入力なら同じ結果になること（再現性・決定論的）', () => {
      const set1 = buildSpoonStarterSet(dummySpoons);
      const set2 = buildSpoonStarterSet(dummySpoons);
      assert.deepEqual(
        set1.items.map((i) => ({ slug: i.lure.slug, weight: i.targetWeightG, reason: i.reason })),
        set2.items.map((i) => ({ slug: i.lure.slug, weight: i.targetWeightG, reason: i.reason })),
        '同じ入力配列なら選定結果と並び順が完全に同一であること'
      );
    });
  });

  describe('buildSpoonPlugStarterSet (ダミールアー)', () => {
    const dummyLures: AnyLure[] = [
      createDummyLure({
        slug: 'spoon-heavy',
        category: 'spoon',
        brandId: 'brand-1',
        variations: [{ name: '2.2g', weightG: 2.2 }],
      }),
      createDummyLure({
        slug: 'spoon-standard',
        category: 'spoon',
        brandId: 'brand-2',
        variations: [{ name: '1.5g', weightG: 1.5 }],
      }),
      createDummyLure({
        slug: 'spoon-light',
        category: 'spoon',
        brandId: 'brand-3',
        variations: [{ name: '1.0g', weightG: 1.0 }],
      }),
      createDummyLure({
        slug: 'spoon-micro',
        category: 'spoon',
        brandId: 'brand-4',
        variations: [{ name: '0.6g', weightG: 0.6 }],
      }),
      createDummyLure({
        slug: 'plug-surface',
        category: 'crank',
        brandId: 'brand-5',
        swimRange: ['surface', 'shallow'],
        variations: [{ name: 'F', weightG: 2.0 }],
      }),
      createDummyLure({
        slug: 'plug-mid',
        category: 'minnow',
        brandId: 'brand-6',
        swimRange: ['mid'],
        variations: [{ name: 'SP', weightG: 3.0 }],
      }),
      createDummyLure({
        slug: 'plug-bottom',
        category: 'bottom',
        brandId: 'brand-7',
        swimRange: ['bottom'],
        variations: [{ name: 'S', weightG: 2.5 }],
      }),
    ];

    test('セットの本数がちょうど7本であること（スプーン4本＋プラグ3本）', () => {
      const set = buildSpoonPlugStarterSet(dummyLures);
      assert.equal(set.id, 'spoon-plug-7');
      assert.equal(set.items.length, 7, '7本セットであること');

      const spoons = set.items.filter((i) => i.lure.category === 'spoon');
      const plugs = set.items.filter((i) => i.lure.category !== 'spoon');
      assert.equal(spoons.length, 4, 'スプーンは4本');
      assert.equal(plugs.length, 3, 'プラグは3本');
    });

    test('プラグは表層・中層・ボトムの泳層がそろうように1本ずつ入ること', () => {
      const set = buildSpoonPlugStarterSet(dummyLures);
      const plugs = set.items.filter((i) => i.lure.category !== 'spoon');

      const hasSurface = plugs.some((p) => p.lure.swimRange?.some((r) => r === 'surface' || r === 'shallow'));
      const hasMid = plugs.some((p) => p.lure.swimRange?.includes('mid'));
      const hasBottom = plugs.some((p) => p.lure.swimRange?.includes('bottom') || p.lure.category === 'bottom');

      assert.ok(hasSurface, '表層対応プラグが含まれること');
      assert.ok(hasMid, '中層対応プラグが含まれること');
      assert.ok(hasBottom, 'ボトム対応プラグが含まれること');
    });

    test('同じ入力なら同じ結果になること', () => {
      const set1 = buildSpoonPlugStarterSet(dummyLures);
      const set2 = buildSpoonPlugStarterSet(dummyLures);
      assert.deepEqual(
        set1.items.map((i) => i.lure.slug),
        set2.items.map((i) => i.lure.slug),
        '7本セットの選定結果が完全に同一であること'
      );
    });
  });

  describe('タイブレーク規則の検証（購入リンク優先・slug順・メーカー分散）', () => {
    test('同じ条件なら購入リンクがあるルアーを先に選ぶ', () => {
      const spoons: AnyLure[] = [
        createDummyLure({
          slug: 'spoon-no-link',
          category: 'spoon',
          brandId: 'brand-a',
          variations: [{ name: '2.4g', weightG: 2.4 }],
        }),
        createDummyLure({
          slug: 'spoon-with-link',
          category: 'spoon',
          brandId: 'brand-a',
          variations: [{ name: '2.4g', weightG: 2.4, amazonLink: 'https://amazon.co.jp/dp/test' }],
        }),
      ];

      const set = buildSpoonStarterSet(spoons);
      assert.equal(set.items[0].lure.slug, 'spoon-with-link', '購入リンクがある方が優先されること');
    });

    test('購入リンクの有無も同じなら slug の辞書順で選ぶ', () => {
      const spoons: AnyLure[] = [
        createDummyLure({
          slug: 'spoon-z',
          category: 'spoon',
          brandId: 'brand-a',
          variations: [{ name: '2.4g', weightG: 2.4 }],
        }),
        createDummyLure({
          slug: 'spoon-a',
          category: 'spoon',
          brandId: 'brand-a',
          variations: [{ name: '2.4g', weightG: 2.4 }],
        }),
      ];

      const set = buildSpoonStarterSet(spoons);
      assert.equal(set.items[0].lure.slug, 'spoon-a', 'slug昇順で選ばれること');
    });

    test('同じメーカーばかりにせず、異なるメーカーを優先する', () => {
      const spoons: AnyLure[] = [
        // 重め枠で brand-x を1本選ぶ
        createDummyLure({
          slug: 'spoon-brand-x-heavy',
          category: 'spoon',
          brandId: 'brand-x',
          variations: [{ name: '2.4g', weightG: 2.4 }],
        }),
        // 中重め枠の候補: brand-x と brand-y (どちらも1.8g)
        createDummyLure({
          slug: 'spoon-brand-x-mid',
          category: 'spoon',
          brandId: 'brand-x',
          variations: [{ name: '1.8g', weightG: 1.8 }],
        }),
        createDummyLure({
          slug: 'spoon-brand-y-mid',
          category: 'spoon',
          brandId: 'brand-y',
          variations: [{ name: '1.8g', weightG: 1.8 }],
        }),
      ];

      const set = buildSpoonStarterSet(spoons);
      assert.equal(set.items[0].lure.slug, 'spoon-brand-x-heavy');
      assert.equal(set.items[1].lure.slug, 'spoon-brand-y-mid', '別メーカーのbrand-yが優先されること');
    });
  });

  describe('実際の全ルアーデータでの結合テスト', () => {
    const allLures = getAllLures();

    test('実データで buildStarterSets が正常に動作し、5本と7本のセットが返る', () => {
      const { spoonSet, spoonPlugSet } = buildStarterSets(allLures);

      assert.equal(spoonSet.items.length, 5, 'スプーン5本セット');
      assert.equal(spoonPlugSet.items.length, 7, 'スプーン＋プラグ7本セット');

      // スプーン5本セットの全ルアーがスプーンであること
      for (const item of spoonSet.items) {
        assert.equal(item.lure.category, 'spoon');
        assert.ok(item.reason.length > 0);
      }

      // 7本セットのスプーン4本、プラグ3本であること
      const plugs = spoonPlugSet.items.filter((i) => i.lure.category !== 'spoon');
      assert.equal(plugs.length, 3, 'プラグは3本');

      // プラグの泳層がそろうこと
      const hasSurface = plugs.some((p) => p.lure.swimRange?.some((r) => r === 'surface' || r === 'shallow'));
      const hasMid = plugs.some((p) => p.lure.swimRange?.includes('mid'));
      const hasBottom = plugs.some((p) => p.lure.swimRange?.includes('bottom') || p.lure.category === 'bottom');

      assert.ok(hasSurface, '表層プラグがあること');
      assert.ok(hasMid, '中層プラグがあること');
      assert.ok(hasBottom, 'ボトムプラグがあること');
    });
  });
});
