import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBoxDistribution,
  analyzeBox,
  encodeSharedBox,
  decodeSharedBox,
  buildBoxShareUrl,
  getLureRepresentativeWeight,
  type SharedBoxData,
} from './box';
import type { LureListItem } from './listData';

function createMockLure(overrides: Partial<LureListItem> & { slug: string; category: LureListItem['category'] }): LureListItem {
  const { slug, category, variations, ...rest } = overrides;
  return {
    id: slug,
    brandId: 'test-brand',
    name: slug,
    nameJa: slug,
    slug,
    category,
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    variations: variations || [{ name: '1.5g', weightG: 1.5 }],
    ...rest,
  };
}

describe('getLureRepresentativeWeight', () => {
  it('ルアーのバリエーション自重を取得する', () => {
    const lure = createMockLure({
      slug: 'spoon-1',
      category: 'spoon',
      variations: [
        { name: '1.2g', weightG: 1.2 },
        { name: '2.5g', weightG: 2.5 },
      ],
    });
    assert.equal(getLureRepresentativeWeight(lure), 1.2);
  });

  it('バリエーションが存在しない場合は 1.5g にフォールバックする', () => {
    const lure = createMockLure({
      slug: 'spoon-empty',
      category: 'spoon',
      variations: [],
    });
    assert.equal(getLureRepresentativeWeight(lure), 1.5);
  });
});

describe('calculateBoxDistribution', () => {
  it('空のボックス（0件）はすべての件数・比率が0になる', () => {
    const dist = calculateBoxDistribution([]);
    assert.equal(dist.total, 0);
    assert.equal(dist.spoonTotal, 0);
    assert.equal(dist.category.spoon, 0);
    assert.equal(dist.categoryPercentages.spoon, 0);
    assert.equal(dist.spoonWeight.under1g, 0);
    assert.equal(dist.spoonWeight.standard, 0);
    assert.equal(dist.spoonWeight.over18g, 0);
    assert.equal(dist.spoonWeightPercentages.under1g, 0);
  });

  it('スプーンの重量帯（〜1.0g / 1.0〜1.8g / 1.8g〜）が正しく分類・集計される', () => {
    const microSpoon = createMockLure({
      slug: 'micro-spoon',
      category: 'spoon',
      variations: [{ name: '0.8g', weightG: 0.8 }],
    });
    const standardSpoon = createMockLure({
      slug: 'standard-spoon',
      category: 'spoon',
      variations: [{ name: '1.5g', weightG: 1.5 }],
    });
    const heavySpoon = createMockLure({
      slug: 'heavy-spoon',
      category: 'spoon',
      variations: [{ name: '2.5g', weightG: 2.5 }],
    });

    const dist = calculateBoxDistribution([microSpoon, standardSpoon, heavySpoon]);
    assert.equal(dist.total, 3);
    assert.equal(dist.spoonTotal, 3);
    assert.equal(dist.category.spoon, 3);
    assert.equal(dist.categoryPercentages.spoon, 100);

    assert.equal(dist.spoonWeight.under1g, 1);
    assert.equal(dist.spoonWeight.standard, 1);
    assert.equal(dist.spoonWeight.over18g, 1);

    assert.equal(dist.spoonWeightPercentages.under1g, 33);
    assert.equal(dist.spoonWeightPercentages.standard, 33);
    assert.equal(dist.spoonWeightPercentages.over18g, 33);
  });

  it('スプーンとプラグ類が混在するボックスで各カテゴリの比率が正しく集計される', () => {
    const spoon = createMockLure({
      slug: 'spoon-1',
      category: 'spoon',
      variations: [{ name: '1.6g', weightG: 1.6 }],
    });
    const crank = createMockLure({
      slug: 'crank-1',
      category: 'crank',
      variations: [{ name: 'DR', weightG: 2.0 }],
    });
    const minnow = createMockLure({
      slug: 'minnow-1',
      category: 'minnow',
      variations: [{ name: '50F', weightG: 3.0 }],
    });
    const vib = createMockLure({
      slug: 'vib-1',
      category: 'vibration',
      variations: [{ name: '2.8g', weightG: 2.8 }],
    });
    const bottom = createMockLure({
      slug: 'bottom-1',
      category: 'bottom',
      variations: [{ name: 'B', weightG: 2.0 }],
    });

    const dist = calculateBoxDistribution([spoon, crank, minnow, vib, bottom]);
    assert.equal(dist.total, 5);
    assert.equal(dist.spoonTotal, 1);
    assert.equal(dist.category.spoon, 1);
    assert.equal(dist.category.crank, 1);
    assert.equal(dist.category.minnow, 1);
    assert.equal(dist.category.vibration, 1);
    assert.equal(dist.category.bottom, 1);
    assert.equal(dist.categoryPercentages.spoon, 20);
    assert.equal(dist.categoryPercentages.crank, 20);
    assert.equal(dist.categoryPercentages.minnow, 20);
    assert.equal(dist.categoryPercentages.vibration, 20);
    assert.equal(dist.categoryPercentages.bottom, 20);

    // スプーン自重比率（1本中1本が 1.6g = standard）
    assert.equal(dist.spoonWeight.standard, 1);
    assert.equal(dist.spoonWeightPercentages.standard, 100);
    assert.equal(dist.spoonWeightPercentages.under1g, 0);
    assert.equal(dist.spoonWeightPercentages.over18g, 0);
  });
});

describe('analyzeBox', () => {
  const allLures: LureListItem[] = [
    createMockLure({
      slug: 'cand-spoon-light',
      category: 'spoon',
      tags: ['定番'],
      variations: [{ name: '0.9g', weightG: 0.9 }],
    }),
    createMockLure({
      slug: 'cand-spoon-standard',
      category: 'spoon',
      tags: ['定番', 'トーナメント実績'],
      variations: [{ name: '1.6g', weightG: 1.6 }],
    }),
    createMockLure({
      slug: 'cand-spoon-heavy',
      category: 'spoon',
      tags: ['放流狙い'],
      variations: [{ name: '2.5g', weightG: 2.5 }],
    }),
    createMockLure({
      slug: 'cand-crank',
      category: 'crank',
      tags: ['定番', '初心者おすすめ'],
      variations: [{ name: 'MR', weightG: 2.0 }],
    }),
    createMockLure({
      slug: 'cand-bottom',
      category: 'bottom',
      tags: ['ボトム攻略'],
      variations: [{ name: '2.0g', weightG: 2.0 }],
    }),
    createMockLure({
      slug: 'cand-minnow',
      category: 'minnow',
      tags: ['大物狙い'],
      variations: [{ name: '50F', weightG: 2.8 }],
    }),
  ];

  it('空のボックスでは基本ルアーの提案（empty-box-start）が出る', () => {
    const analysis = analyzeBox([], allLures);
    assert.equal(analysis.distribution.total, 0);
    assert.ok(analysis.recommendations.some((r) => r.id === 'empty-box-start'));
  });

  it('スプーンだけのボックスで「クランクがない」「重いスプーンがない」の提案が出る', () => {
    // 1.2g のスプーンのみ登録されたボックス（クランクなし、1.8g以上の重いスプーンなし）
    const boxLures = [
      createMockLure({
        slug: 'my-standard-spoon',
        category: 'spoon',
        variations: [{ name: '1.2g', weightG: 1.2 }],
      }),
    ];

    const analysis = analyzeBox(boxLures, allLures);

    // クランク不足提案の確認
    const missingCrank = analysis.recommendations.find((r) => r.id === 'missing-crank');
    assert.ok(missingCrank, 'missing-crank が提案に含まれていること');
    assert.ok(missingCrank.title.includes('クランク'));
    assert.ok(missingCrank.candidateLures.some((l) => l.category === 'crank'));

    // 重いスプーン不足提案の確認
    const missingHeavySpoon = analysis.recommendations.find((r) => r.id === 'missing-heavy-spoon');
    assert.ok(missingHeavySpoon, 'missing-heavy-spoon が提案に含まれていること');
    assert.ok(missingHeavySpoon.title.includes('重いスプーン'));
    assert.ok(
      missingHeavySpoon.candidateLures.some(
        (l) => l.category === 'spoon' && l.variations.some((v) => v.weightG >= 1.8)
      ),
      '重いスプーンの候補ルアーが提案されること'
    );
  });

  it('重いスプーンのみのボックスで「マイクロスプーンがない」提案が出る', () => {
    const boxLures = [
      createMockLure({
        slug: 'my-heavy-spoon',
        category: 'spoon',
        variations: [{ name: '2.5g', weightG: 2.5 }],
      }),
    ];

    const analysis = analyzeBox(boxLures, allLures);

    const missingMicro = analysis.recommendations.find((r) => r.id === 'missing-micro-spoon');
    assert.ok(missingMicro, 'missing-micro-spoon が提案に含まれていること');
    assert.ok(missingMicro.title.includes('マイクロスプーン'));
    assert.ok(
      missingMicro.candidateLures.some(
        (l) => l.category === 'spoon' && l.variations.some((v) => v.weightG <= 1.0)
      )
    );
  });

  it('スプーンがないボックスでは「スプーンの不足」が提案される', () => {
    const boxLures = [
      createMockLure({
        slug: 'my-crank',
        category: 'crank',
        variations: [{ name: 'MR', weightG: 2.0 }],
      }),
    ];

    const analysis = analyzeBox(boxLures, allLures);
    const missingSpoon = analysis.recommendations.find((r) => r.id === 'missing-spoon');
    assert.ok(missingSpoon, 'missing-spoon が提案に含まれていること');
  });

  it('ボックスに既に含まれているルアーは候補から除外される', () => {
    const boxLures = [
      createMockLure({
        slug: 'cand-spoon-standard',
        category: 'spoon',
        variations: [{ name: '1.6g', weightG: 1.6 }],
      }),
    ];

    const analysis = analyzeBox(boxLures, allLures);
    for (const rec of analysis.recommendations) {
      assert.ok(
        !rec.candidateLures.some((l) => l.slug === 'cand-spoon-standard'),
        `cand-spoon-standard は候補に含まれてはならない (${rec.id})`
      );
    }
  });

  it('シチュエーションタグが指定された場合、特化診断の提案が生成される', () => {
    const boxLures = [
      createMockLure({
        slug: 'my-spoon',
        category: 'spoon',
        variations: [{ name: '1.6g', weightG: 1.6 }],
      }),
    ];

    const analysis = analyzeBox(boxLures, allLures, 'stocking-rush');
    assert.equal(analysis.situationTag?.id, 'stocking-rush');
    const situationRec = analysis.recommendations.find((r) => r.id === 'situation-stocking-rush');
    assert.ok(situationRec, '放流特化診断のレコメンドが含まれること');
  });
});

describe('encodeSharedBox / decodeSharedBox / buildBoxShareUrl', () => {
  it('共有データをURLセーフBase64にエンコードし、正しくデコードして復元できる', () => {
    const original: SharedBoxData = {
      name: '放流・サーチ用ボックス',
      slugs: ['forest-miu', 'valkein-hi-burst'],
      tag: 'stocking-rush',
      items: [
        { slug: 'forest-miu', variationName: '2.2g', color: 'オレキン (オレンジゴールド)' },
        { slug: 'valkein-hi-burst', variationName: '1.6g' },
      ],
    };

    const encoded = encodeSharedBox(original);
    assert.ok(typeof encoded === 'string' && encoded.length > 0);
    // URLセーフであること（+ / = を含まない）
    assert.doesNotMatch(encoded, /[+/=]/);

    const decoded = decodeSharedBox(encoded);
    assert.ok(decoded);
    assert.equal(decoded.name, '放流・サーチ用ボックス');
    assert.deepEqual(decoded.slugs, ['forest-miu', 'valkein-hi-burst']);
    assert.equal(decoded.tag, 'stocking-rush');
    assert.equal(decoded.items?.length, 2);
    assert.equal(decoded.items?.[0].slug, 'forest-miu');
    assert.equal(decoded.items?.[0].variationName, '2.2g');
    assert.equal(decoded.items?.[0].color, 'オレキン (オレンジゴールド)');
  });

  it('不正・破損した文字列はデコード時に安全に null を返す', () => {
    assert.equal(decodeSharedBox(''), null);
    assert.equal(decodeSharedBox('invalid-base64-%%%'), null);
    assert.equal(decodeSharedBox('bm90LWpzb24='), null); // base64 of "not-json"
  });

  it('buildBoxShareUrl がクリーンな共有URLを構築する', () => {
    const data: SharedBoxData = {
      name: 'テストボックス',
      slugs: ['forest-miu'],
    };

    const url = buildBoxShareUrl('https://example.com', data);
    assert.ok(url.startsWith('https://example.com/box/?share='));

    const code = url.split('?share=')[1];
    const decoded = decodeSharedBox(code);
    assert.ok(decoded);
    assert.equal(decoded.name, 'テストボックス');
    assert.deepEqual(decoded.slugs, ['forest-miu']);
  });
});
