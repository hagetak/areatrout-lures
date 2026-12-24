import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BODY_MATERIALS,
  ALL_BUOYANCIES,
  ALL_CATEGORIES,
  ALL_FIELD_TYPES,
  ALL_PRICE_RANGES,
  FIELD_TYPE_THRESHOLD,
  LENGTH_DEFAULT,
  WEIGHT_DEFAULT,
  NON_RAINBOW_FISH_THRESHOLD,
  countFieldTypeLures,
  countNonRainbowLures,
  isDetailedTargetFishAvailable,
  isFieldTypeAvailable,
  filterAndSortLures,
  type LureFilterCriteria,
  isOwnedFilterAvailable,
} from './lureFilter';
import type { BrandListItem, LureListItem } from './listData';
import { toLureListItem } from './listData';
import type { Lure } from './types';
import { parseJstDateKey } from './utils';

const BRANDS: BrandListItem[] = [
  { id: 'smith', name: 'SMITH', nameJa: 'スミス', slug: 'smith', priceRange: 'mid', description: '' },
  { id: 'duo', name: 'DUO', nameJa: 'デュオ', slug: 'duo', priceRange: 'entry', description: '' },
  { id: 'ito', name: 'ITO.CRAFT', nameJa: 'イトウクラフト', slug: 'ito', priceRange: 'high', description: '' },
];

const BRAND_PRICE_MAP = new Map(BRANDS.map((b) => [b.id, b.priceRange]));

const LURES: LureListItem[] = [
  {
    id: 'smith-d-contact',
    brandId: 'smith',
    name: 'D-Contact',
    nameJa: 'D-コンタクト',
    slug: 'smith-d-contact',
    category: 'minnow',
    buoyancy: 'heavy-sinking',
    bodyMaterial: 'plastic',
    targetFish: ['yamame', 'iwana'],
    swimRange: ['mid', 'deep'],
    releaseYear: 2004,
    tags: ['定番', '放流狙い'],
    variations: [
      { name: '50', lengthMm: 50, weightG: 4.5 },
      { name: '63', lengthMm: 63, weightG: 7.0 },
    ],
  },
  {
    id: 'duo-ryuki',
    brandId: 'duo',
    name: 'Spearhead Ryuki',
    nameJa: 'スピアヘッド リュウキ',
    slug: 'duo-ryuki',
    category: 'minnow',
    buoyancy: 'sinking',
    bodyMaterial: 'plastic',
    targetFish: ['yamame', 'brown'],
    swimRange: ['surface', 'mid'],
    releaseDate: '2026-06-01',
    releaseYear: 2026,
    tags: ['定番', 'コスパ優秀'],
    variations: [
      { name: '45S', lengthMm: 45, weightG: 4.0 },
      { name: '50F', lengthMm: 50, weightG: 2.8, buoyancy: 'floating' },
      { name: '70S', lengthMm: 70, weightG: 7.5 },
    ],
  },
  {
    id: 'ito-bowie',
    brandId: 'ito',
    name: 'Bowie',
    nameJa: 'ボウイ',
    slug: 'ito-bowie',
    category: 'minnow',
    buoyancy: 'sinking',
    bodyMaterial: 'balsa',
    targetFish: ['iwana', 'tiger'],
    releaseDate: '2026-06-01',
    releaseYear: 2026,
    tags: ['スレ対策'],
    variations: [
      { name: '42S', lengthMm: 42, weightG: 2.8 },
      { name: '50S', lengthMm: 50, weightG: 4.0 },
    ],
  },
];

function createCriteria(overrides: Partial<LureFilterCriteria> = {}): LureFilterCriteria {
  return {
    selectedBrands: BRANDS.map((b) => b.id),
    allBrandsCount: BRANDS.length,
    selectedBuoyancies: ALL_BUOYANCIES,
    selectedMaterials: ALL_BODY_MATERIALS,
    selectedCategories: ALL_CATEGORIES,
    selectedTargetFish: [],
    selectedFieldTypes: [],
    selectedSwimRanges: [],
    selectedPriceRanges: ALL_PRICE_RANGES,
    selectedReleaseYears: [],
    minReleaseYear: null,
    maxReleaseYear: null,
    selectedTags: [],
    lengthRange: LENGTH_DEFAULT,
    weightRange: WEIGHT_DEFAULT,
    sortBy: 'recommended',
    today: parseJstDateKey('2026-12-01'),
    ...overrides,
  };
}

describe('filterAndSortLures', () => {
  test('既定条件では全ルアーと全バリエーションを元の順序のまま返す', () => {
    const res = filterAndSortLures(LURES, BRAND_PRICE_MAP, createCriteria());
    assert.deepEqual(
      res.map((l) => l.id),
      ['smith-d-contact', 'duo-ryuki', 'ito-bowie']
    );
    assert.equal(res[1].matchedVariations.length, 3);
  });

  test('メーカー・素材・価格帯で絞り込める', () => {
    const byBrand = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedBrands: ['smith'] })
    );
    assert.deepEqual(byBrand.map((l) => l.id), ['smith-d-contact']);

    const byMaterial = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedMaterials: ['balsa'] })
    );
    assert.deepEqual(byMaterial.map((l) => l.id), ['ito-bowie']);

    const byPrice = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedPriceRanges: ['entry', 'high'] })
    );
    assert.deepEqual(byPrice.map((l) => l.id), ['duo-ryuki', 'ito-bowie']);
  });

  test('バリエーション単位の浮力・全長・自重で matchedVariations を絞り込む', () => {
    const floatingOnly = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedBuoyancies: ['floating'] })
    );
    assert.deepEqual(floatingOnly.map((l) => l.id), ['duo-ryuki']);
    assert.deepEqual(floatingOnly[0].matchedVariations.map((v) => v.name), ['50F']);

    const compactLight = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({
        lengthRange: { begin: 42, end: 45 },
        weightRange: { begin: 2.8, end: 4.0 },
      })
    );
    assert.deepEqual(compactLight.map((l) => l.id), ['duo-ryuki', 'ito-bowie']);
    assert.deepEqual(compactLight[0].matchedVariations.map((v) => v.name), ['45S']);
    assert.deepEqual(compactLight[1].matchedVariations.map((v) => v.name), ['42S']);
  });

  test('対象魚（OR）・水域規模（OR、未設定除外）・タグ（AND、動的「新作」対応）で絞り込む', () => {
    const byFish = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedTargetFish: ['brown', 'tiger'] })
    );
    assert.deepEqual(byFish.map((l) => l.id), ['duo-ryuki', 'ito-bowie']);

    const byStream = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedSwimRanges: ['surface'] })
    );
    assert.deepEqual(byStream.map((l) => l.id), ['duo-ryuki']);

    const byTagsAnd = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedTags: ['新作', '定番'] })
    );
    assert.deepEqual(byTagsAnd.map((l) => l.id), ['duo-ryuki']);

    // 1年経過後は動的「新作」タグが外れる
    const expiredNew = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({
        selectedTags: ['新作'],
        today: parseJstDateKey('2027-06-02'),
      })
    );
    assert.deepEqual(expiredNew, []);
  });

  test('発売年（指定年 OR・範囲）で絞り込める', () => {
    const exact = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ selectedReleaseYears: [2004] })
    );
    assert.deepEqual(exact.map((l) => l.id), ['smith-d-contact']);

    const range = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ minReleaseYear: 2020, maxReleaseYear: 2026 })
    );
    assert.deepEqual(range.map((l) => l.id), ['duo-ryuki', 'ito-bowie']);
  });

  test('全ソート順（release-desc / length / weight / name-asc）が期待どおりに並ぶ', () => {
    // release-desc: 2026-06-01 同士は日本語名昇順（スピアヘッド リュウキ < ボウイ）、次に 2004
    const releaseDesc = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ sortBy: 'release-desc' })
    );
    assert.deepEqual(releaseDesc.map((l) => l.id), ['duo-ryuki', 'ito-bowie', 'smith-d-contact']);

    // length-asc: minLen 42 (bowie) < 45 (ryuki) < 50 (d-contact)
    const lengthAsc = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ sortBy: 'length-asc' })
    );
    assert.deepEqual(lengthAsc.map((l) => l.id), ['ito-bowie', 'duo-ryuki', 'smith-d-contact']);

    // length-desc: maxLen 70 (ryuki) > 63 (d-contact) > 50 (bowie)
    const lengthDesc = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ sortBy: 'length-desc' })
    );
    assert.deepEqual(lengthDesc.map((l) => l.id), ['duo-ryuki', 'smith-d-contact', 'ito-bowie']);

    // weight-desc: maxW 9.0 (ryuki) > 7.0 (d-contact) > 4.0 (bowie)
    const weightDesc = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ sortBy: 'weight-desc' })
    );
    assert.deepEqual(weightDesc.map((l) => l.id), ['duo-ryuki', 'smith-d-contact', 'ito-bowie']);

    // weight-asc: minW 2.8 (ryuki, bowie) < 4.5 (d-contact)
    const weightAsc = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ sortBy: 'weight-asc' })
    );
    assert.equal(weightAsc[2].id, 'smith-d-contact');

    // name-asc: D-コンタクト < スピアヘッド リュウキ < ボウイ
    const nameAsc = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({ sortBy: 'name-asc' })
    );
    assert.deepEqual(nameAsc.map((l) => l.id), ['smith-d-contact', 'duo-ryuki', 'ito-bowie']);
  });

  test('ソートは全バリエーションではなく matchedVariations に基づいて行われる', () => {
    // 55mm以下のみに絞ると、リュウキの最大長は 50mm（70S除外）、D-コンタクトも 50mm（63除外）
    // 自重は D-コンタクト(4.5g) > リュウキ(4.0g) = ボウイ(4.0g)
    const res = filterAndSortLures(
      LURES,
      BRAND_PRICE_MAP,
      createCriteria({
        lengthRange: { begin: 30, end: 55 },
        sortBy: 'weight-desc',
      })
    );
    assert.equal(res[0].id, 'smith-d-contact');
  });
});

describe('エリア向けの絞り込み', () => {
  const SPOON: LureListItem = {
    id: 'forest-test-spoon',
    brandId: 'smith',
    name: 'Test Spoon',
    slug: 'forest-test-spoon',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    hookType: 'single',
    colorTypes: ['metallic', 'glow'],
    // スプーンは全長非公表が多い
    variations: [{ name: '1.6g', weightG: 1.6 }],
  };
  const all = [...LURES, SPOON];

  test('全長が非公表のバリエーションは全長条件で落とさず、自重条件では絞る', () => {
    const narrowLength = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ lengthRange: { begin: 60, end: 70 } }));
    assert.ok(narrowLength.some((l) => l.id === SPOON.id));
    const heavy = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ weightRange: { begin: 2.0, end: 8.0 } }));
    assert.ok(!heavy.some((l) => l.id === SPOON.id));
  });

  test('全長の昇順・降順で、全長不明のものは末尾に回る', () => {
    const asc = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ sortBy: 'length-asc' }));
    const desc = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ sortBy: 'length-desc' }));
    assert.equal(asc.at(-1)?.id, SPOON.id);
    assert.equal(desc.at(-1)?.id, SPOON.id);
  });

  test('カラー系統は「その系統の色が1色でもある」で絞り込む（OR）', () => {
    const glow = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ selectedColorTypes: ['glow'] }));
    assert.deepEqual(glow.map((l) => l.id), [SPOON.id]);
    const pelletOrGlow = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ selectedColorTypes: ['pellet', 'glow'] }));
    assert.deepEqual(pelletOrGlow.map((l) => l.id), [SPOON.id]);
    const pellet = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ selectedColorTypes: ['pellet'] }));
    assert.deepEqual(pellet, []);
  });

  test('標準フック仕様で絞り込める（フック仕様が不明なルアーは除く）', () => {
    const single = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ selectedHookTypes: ['single'] }));
    assert.deepEqual(single.map((l) => l.id), [SPOON.id]);
  });

  test('singleHookOnly: true のとき、シングル標準のルアーのみに絞り込める', () => {
    const barblessSpoon: LureListItem = {
      ...SPOON,
      id: 'barbless-spoon',
      slug: 'barbless-spoon',
      barbless: true,
    };
    const testLures = [...all, barblessSpoon];
    const res = filterAndSortLures(testLures, BRAND_PRICE_MAP, createCriteria({ singleHookOnly: true }));
    assert.deepEqual(res.map((l) => l.id).sort(), ['barbless-spoon', SPOON.id].sort());
  });

  test('ownedOnly: true のとき、管理人所持のルアーのみに絞り込める', () => {
    const ownedSpoon: LureListItem = { ...SPOON, id: 'owned-spoon', slug: 'owned-spoon', owner: { owned: true } };
    const favoriteOnly: LureListItem = { ...SPOON, id: 'fav-spoon', slug: 'fav-spoon', owner: { favorite: true } };
    const testLures = [...all, ownedSpoon, favoriteOnly];
    const res = filterAndSortLures(testLures, BRAND_PRICE_MAP, createCriteria({ ownedOnly: true }));
    assert.deepEqual(res.map((l) => l.id), ['owned-spoon']);
    const off = filterAndSortLures(testLures, BRAND_PRICE_MAP, createCriteria({ ownedOnly: false }));
    assert.equal(off.length, testLures.length);
  });

  test('isOwnedFilterAvailable は管理人所持が1件以上あるときだけ true', () => {
    assert.equal(isOwnedFilterAvailable(all), false);
    assert.equal(isOwnedFilterAvailable([...all, { ...SPOON, id: 'o', slug: 'o', owner: { favorite: true } }]), false);
    assert.equal(isOwnedFilterAvailable([...all, { ...SPOON, id: 'o', slug: 'o', owner: { owned: true } }]), true);
  });

  test('barblessOnly: true のとき、バーブレス明記のルアーのみに絞り込める', () => {
    const barblessSpoon: LureListItem = {
      ...SPOON,
      id: 'barbless-spoon',
      slug: 'barbless-spoon',
      barbless: true,
    };
    const testLures = [...all, barblessSpoon];
    const res = filterAndSortLures(testLures, BRAND_PRICE_MAP, createCriteria({ barblessOnly: true }));
    assert.deepEqual(res.map((l) => l.id), ['barbless-spoon']);
  });

  test('singleHookOnly と barblessOnly の両方が true のとき、シングルかつバーブレスのルアーのみに絞り込める', () => {
    const barblessSpoon: LureListItem = {
      ...SPOON,
      id: 'barbless-spoon',
      slug: 'barbless-spoon',
      barbless: true,
    };
    const trebleBarbless: LureListItem = {
      ...SPOON,
      id: 'treble-barbless',
      slug: 'treble-barbless',
      hookType: 'treble',
      barbless: true,
    };
    const testLures = [...all, barblessSpoon, trebleBarbless];
    const res = filterAndSortLures(testLures, BRAND_PRICE_MAP, createCriteria({ singleHookOnly: true, barblessOnly: true }));
    assert.deepEqual(res.map((l) => l.id), ['barbless-spoon']);
  });

  test('トグルが false のときはフック仕様で除外されない', () => {
    const res = filterAndSortLures(all, BRAND_PRICE_MAP, createCriteria({ singleHookOnly: false, barblessOnly: false }));
    assert.equal(res.length, all.length);
  });
});

describe('得意な操作での絞り込み', () => {
  test('選んだ操作のどれかが得意なルアーだけを返す（OR）。操作が未登録のルアーは除く', () => {
    const minnow: LureListItem = {
      id: 'test-minnow', brandId: 'smith', name: 'Test Minnow', slug: 'test-minnow', category: 'minnow',
      buoyancy: 'floating', bodyMaterial: 'plastic', targetFish: ['rainbow', 'iwana'],
      retrieveStyle: ['twitch', 'stop-and-go'], variations: [{ name: '50F', lengthMm: 50, weightG: 2.5 }],
    };
    const res = filterAndSortLures([...LURES, minnow], BRAND_PRICE_MAP, createCriteria({ selectedRetrieveStyles: ['stop-and-go', 'lift-fall'] }));
    assert.deepEqual(res.map((l) => l.id), ['test-minnow']);
  });
});

describe('対象魚フィルターの見直し（イロモノ対応トグルとしきい値判定）', () => {
  const RAINBOW_ONLY_LURE: LureListItem = {
    id: 'rainbow-spoon',
    brandId: 'smith',
    name: 'Rainbow Spoon',
    slug: 'rainbow-spoon',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    variations: [{ name: '1.5g', weightG: 1.5 }],
  };

  const IROMONO_LURE: LureListItem = {
    id: 'iromono-minnow',
    brandId: 'smith',
    name: 'Iromono Minnow',
    slug: 'iromono-minnow',
    category: 'minnow',
    buoyancy: 'floating',
    bodyMaterial: 'plastic',
    targetFish: ['rainbow', 'yamame', 'iwana'],
    variations: [{ name: '50F', lengthMm: 50, weightG: 2.5 }],
  };

  test('countNonRainbowLures はニジマス以外を含むルアーの件数を正しく数える', () => {
    assert.equal(countNonRainbowLures([RAINBOW_ONLY_LURE]), 0);
    assert.equal(countNonRainbowLures([RAINBOW_ONLY_LURE, IROMONO_LURE]), 1);
    // LURES は yamame/iwana, yamame/brown, iwana/tiger の3件ともニジマス以外を含む
    assert.equal(countNonRainbowLures(LURES), 3);
  });

  test('isDetailedTargetFishAvailable はニジマス以外のルアーが10件（NON_RAINBOW_FISH_THRESHOLD）未満でfalse、10件以上でtrue', () => {
    assert.equal(NON_RAINBOW_FISH_THRESHOLD, 10);

    const nineLures: LureListItem[] = Array.from({ length: 9 }, (_, i) => ({
      ...IROMONO_LURE,
      id: `iromono-${i}`,
    }));
    assert.equal(isDetailedTargetFishAvailable(nineLures), false);

    const tenLures: LureListItem[] = Array.from({ length: 10 }, (_, i) => ({
      ...IROMONO_LURE,
      id: `iromono-${i}`,
    }));
    assert.equal(isDetailedTargetFishAvailable(tenLures), true);
  });

  test('nonRainbowOnly: true のとき、ニジマス以外（イロモノ）が明記されたルアーのみに絞り込める', () => {
    const mixed = [RAINBOW_ONLY_LURE, IROMONO_LURE];
    const filtered = filterAndSortLures(
      mixed,
      BRAND_PRICE_MAP,
      createCriteria({ nonRainbowOnly: true })
    );
    assert.deepEqual(filtered.map((l) => l.id), [IROMONO_LURE.id]);
  });

  test('nonRainbowOnly: false のときはニジマスのみのルアーも除外されない', () => {
    const mixed = [RAINBOW_ONLY_LURE, IROMONO_LURE];
    const filtered = filterAndSortLures(
      mixed,
      BRAND_PRICE_MAP,
      createCriteria({ nonRainbowOnly: false })
    );
    assert.equal(filtered.length, 2);
  });
});

describe('フック仕様バッジ（シングルバーブレス標準・標準フック不明）のタグ付与', () => {
  const BASE_LURE: Lure = {
    id: 'test-lure',
    brandId: 'smith',
    name: 'Test Lure',
    slug: 'test-lure',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    variations: [{ name: '1.5g', weightG: 1.5 }],
    referenceSources: [],
    lastUpdatedAt: '2026-01-01',
  };

  test('barbless: true のとき、「シングルバーブレス標準」タグが付与される', () => {
    const lure: Lure = { ...BASE_LURE, hookType: 'single', barbless: true };
    const item = toLureListItem(lure, 'SMITH');
    assert.ok(item.tags?.includes('シングルバーブレス標準'));
    assert.equal(item.barbless, true);
  });

  test('hookType が空（未定義）のとき、「標準フック不明」タグが付与される', () => {
    const lure: Lure = { ...BASE_LURE, hookType: undefined };
    const item = toLureListItem(lure, 'SMITH');
    assert.ok(item.tags?.includes('標準フック不明'));
    assert.ok(!item.tags?.includes('シングルバーブレス標準'));
  });

  test('hookType: "single" で barbless が未設定のときは追加タグが付かない', () => {
    const lure: Lure = { ...BASE_LURE, hookType: 'single' };
    const item = toLureListItem(lure, 'SMITH');
    assert.ok(!item.tags?.includes('シングルバーブレス標準'));
    assert.ok(!item.tags?.includes('標準フック不明'));
  });
});

describe('釣り場タイプ（ポンド/ストリーム）の絞り込みとしきい値判定', () => {
  test('ALL_FIELD_TYPES は pond と stream を含む', () => {
    assert.deepEqual(ALL_FIELD_TYPES, ['pond', 'stream']);
  });

  const POND_LURE: LureListItem = {
    id: 'pond-crank',
    brandId: 'smith',
    name: 'Pond Crank',
    slug: 'pond-crank',
    category: 'crank',
    buoyancy: 'floating',
    bodyMaterial: 'plastic',
    targetFish: ['rainbow'],
    fieldType: ['pond'],
    variations: [{ name: 'F', lengthMm: 30, weightG: 2.0 }],
  };

  const STREAM_LURE: LureListItem = {
    id: 'stream-minnow',
    brandId: 'smith',
    name: 'Stream Minnow',
    slug: 'stream-minnow',
    category: 'minnow',
    buoyancy: 'sinking',
    bodyMaterial: 'plastic',
    targetFish: ['yamame', 'iwana'],
    fieldType: ['stream'],
    variations: [{ name: '50S', lengthMm: 50, weightG: 4.5 }],
  };

  const BOTH_FIELD_LURE: LureListItem = {
    id: 'versatile-spoon',
    brandId: 'smith',
    name: 'Versatile Spoon',
    slug: 'versatile-spoon',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    fieldType: ['pond', 'stream'],
    variations: [{ name: '2.5g', weightG: 2.5 }],
  };

  const NO_FIELD_LURE: LureListItem = {
    id: 'no-field-lure',
    brandId: 'smith',
    name: 'No Field Lure',
    slug: 'no-field-lure',
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    variations: [{ name: '1.5g', weightG: 1.5 }],
  };

  test('countFieldTypeLures は fieldType が設定されているルアーの件数を正しく数える', () => {
    assert.equal(countFieldTypeLures([NO_FIELD_LURE]), 0);
    assert.equal(countFieldTypeLures([POND_LURE, STREAM_LURE, BOTH_FIELD_LURE, NO_FIELD_LURE]), 3);
  });

  test('isFieldTypeAvailable は fieldType を持つルアーが9件なら出ない（false）、10件なら出る（true）', () => {
    assert.equal(FIELD_TYPE_THRESHOLD, 10);

    const nineLures: LureListItem[] = Array.from({ length: 9 }, (_, i) => ({
      ...STREAM_LURE,
      id: `stream-${i}`,
    }));
    assert.equal(isFieldTypeAvailable(nineLures), false);

    const tenLures: LureListItem[] = Array.from({ length: 10 }, (_, i) => ({
      ...STREAM_LURE,
      id: `stream-${i}`,
    }));
    assert.equal(isFieldTypeAvailable(tenLures), true);
  });

  test('selectedFieldTypes で選んだタイプに合致するルアーのみに絞り込める（OR一致）', () => {
    const list = [POND_LURE, STREAM_LURE, BOTH_FIELD_LURE, NO_FIELD_LURE];

    // ストリーム向きで絞り込み
    const streamOnly = filterAndSortLures(
      list,
      BRAND_PRICE_MAP,
      createCriteria({ selectedFieldTypes: ['stream'] })
    );
    assert.deepEqual(
      streamOnly.map((l) => l.id),
      ['stream-minnow', 'versatile-spoon']
    );

    // ポンド向きで絞り込み
    const pondOnly = filterAndSortLures(
      list,
      BRAND_PRICE_MAP,
      createCriteria({ selectedFieldTypes: ['pond'] })
    );
    assert.deepEqual(
      pondOnly.map((l) => l.id),
      ['pond-crank', 'versatile-spoon']
    );

    // 複数選択（ポンドまたはストリーム）: fieldType を持つルアーがすべて合致
    const bothSelected = filterAndSortLures(
      list,
      BRAND_PRICE_MAP,
      createCriteria({ selectedFieldTypes: ['pond', 'stream'] })
    );
    assert.deepEqual(
      bothSelected.map((l) => l.id),
      ['pond-crank', 'stream-minnow', 'versatile-spoon']
    );
  });

  test('selectedFieldTypes が空配列の場合は fieldType 未設定のルアーも含め全件が対象になる', () => {
    const list = [POND_LURE, STREAM_LURE, BOTH_FIELD_LURE, NO_FIELD_LURE];
    const res = filterAndSortLures(
      list,
      BRAND_PRICE_MAP,
      createCriteria({ selectedFieldTypes: [] })
    );
    assert.equal(res.length, 4);
  });
});


