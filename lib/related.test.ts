import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getRelatedLures, calculateRelatedScore, isLengthRangeOverlapping } from './related';
import { Lure } from './types';
import { getAllLures } from './data';

const createMockLure = (overrides: Partial<Lure>): Lure => ({
  id: overrides.slug || 'mock-lure',
  brandId: 'brand-a',
  name: 'Mock Lure',
  category: 'minnow',
  buoyancy: 'sinking',
  bodyMaterial: 'plastic',
  targetFish: ['yamame'],
  slug: 'mock-lure',
  variations: [{ name: '50S', lengthMm: 50, weightG: 4.5 }],
  ...overrides,
});

describe('getRelatedLures', () => {
  it('自分自身（slug が同じもの）は除外する', () => {
    const target = createMockLure({ slug: 'target', brandId: 'brand-a' });
    const sameSlug = createMockLure({ slug: 'target', brandId: 'brand-b' });
    const other = createMockLure({ slug: 'other', brandId: 'brand-b' });

    const related = getRelatedLures(target, [sameSlug, other]);
    assert.equal(related.length, 1);
    assert.equal(related[0].slug, 'other');
  });

  it('limit を守る（デフォルト 6 件、指定件数）', () => {
    const target = createMockLure({ slug: 'target' });
    const pool = Array.from({ length: 10 }, (_, i) =>
      createMockLure({ slug: `lure-${i}`, brandId: `brand-${i}` })
    );

    const defaultLimit = getRelatedLures(target, pool);
    assert.equal(defaultLimit.length, 6);

    const customLimit = getRelatedLures(target, pool, 3);
    assert.equal(customLimit.length, 3);
  });

  it('浮力が同じものが上位に来る', () => {
    const target = createMockLure({ slug: 'target', buoyancy: 'sinking', brandId: 'brand-a' });

    // 他社・同じ種別・同じ魚種・同じ全長・同じ自重・同じ浮力 (+4 + 2 + 2 + 2 + 1 + 1 = 12点)
    const sameBuoyancy = createMockLure({
      slug: 'same-buoyancy',
      buoyancy: 'sinking',
      brandId: 'brand-b',
    });

    // 他社・同じ種別・同じ魚種・同じ全長・同じ自重・違う浮力 (+4 + 0 + 2 + 2 + 1 + 1 = 10点)
    const diffBuoyancy = createMockLure({
      slug: 'diff-buoyancy',
      buoyancy: 'floating',
      brandId: 'brand-b',
    });

    const related = getRelatedLures(target, [diffBuoyancy, sameBuoyancy]);
    assert.equal(related.length, 2);
    assert.equal(related[0].slug, 'same-buoyancy');
    assert.equal(related[1].slug, 'diff-buoyancy');
  });

  it('スコア 0 は含まない', () => {
    const target = createMockLure({
      slug: 'target',
      brandId: 'brand-a',
      buoyancy: 'sinking',
      variations: [{ name: '50S', lengthMm: 50, weightG: 4.5 }],
      targetFish: ['yamame'],
      swimRange: ['mid'],
    });

    // 同メーカー、違う種別、違う浮力、±10mm外のサイズ(80mm vs 50mm)、自重も離れている、異なる対象魚、異なる泳層 -> スコア0
    const zeroScoreLure = createMockLure({
      slug: 'zero-score',
      brandId: 'brand-a',
      category: 'spoon',
      buoyancy: 'floating',
      variations: [{ name: '80F', lengthMm: 80, weightG: 10.0 }],
      targetFish: ['tiger'],
      swimRange: ['deep'],
    });

    // 別メーカーで+1点あるルアー
    const nonZeroLure = createMockLure({
      slug: 'non-zero',
      brandId: 'brand-b',
      category: 'spoon',
      buoyancy: 'floating',
      variations: [{ name: '80F', lengthMm: 80, weightG: 10.0 }],
      targetFish: ['tiger'],
    });

    const related = getRelatedLures(target, [zeroScoreLure, nonZeroLure]);
    assert.equal(related.length, 1);
    assert.equal(related[0].slug, 'non-zero');
  });

  it('結果が決定的である（2回呼んでも同じ順序、同点は発売日降順→slug昇順）', () => {
    const target = createMockLure({ slug: 'target', brandId: 'brand-a' });

    const lure1 = createMockLure({
      slug: 'beta',
      brandId: 'brand-b',
      releaseYear: 2020,
    });
    const lure2 = createMockLure({
      slug: 'alpha',
      brandId: 'brand-b',
      releaseYear: 2020,
    });
    const lure3 = createMockLure({
      slug: 'gamma',
      brandId: 'brand-b',
      releaseYear: 2024,
    });

    // lure3 は発売年が新しいので上位、lure1 と lure2 は発売年同じで slug 昇順 ('alpha' < 'beta')
    const pool = [lure1, lure3, lure2];
    const res1 = getRelatedLures(target, pool);
    const res2 = getRelatedLures(target, pool);

    assert.deepEqual(
      res1.map((l) => l.slug),
      ['gamma', 'alpha', 'beta']
    );
    assert.deepEqual(
      res2.map((l) => l.slug),
      ['gamma', 'alpha', 'beta']
    );
  });

  it('実際のデータ（Forest MIU と ValkeIN HI BURST）で相互に関連ルアーとして取得できる', () => {
    // 代表 2 件だけで検証する（収録データが増えても結果が変わらないように）
    const allLures = getAllLures().filter((l) => l.slug === 'forest-miu' || l.slug === 'valkein-hi-burst');
    const dContact = allLures.find((l) => l.slug === 'forest-miu');
    const ryuki = allLures.find((l) => l.slug === 'valkein-hi-burst');

    assert.ok(dContact, 'forest-miu が存在すること');
    assert.ok(ryuki, 'valkein-hi-burst が存在すること');

    const relatedToContact = getRelatedLures(dContact, allLures);
    assert.equal(relatedToContact.length, 1);
    assert.equal(relatedToContact[0].slug, 'valkein-hi-burst');

    const relatedToRyuki = getRelatedLures(ryuki, allLures);
    assert.equal(relatedToRyuki.length, 1);
    assert.equal(relatedToRyuki[0].slug, 'forest-miu');
  });
});

describe('calculateRelatedScore & isLengthRangeOverlapping', () => {
  it('全長レンジ ±10mm の境界条件を正確に判定する', () => {
    const target = createMockLure({
      slug: 'target',
      variations: [
        { name: '50', lengthMm: 50, weightG: 4.5 },
        { name: '70', lengthMm: 70, weightG: 9.0 },
      ], // レンジ: 50〜70mm, 許容範囲: 40〜80mm
    });

    // 最小値が 80mm -> 許容上限 80mm に重なる (true)
    const cand80 = createMockLure({
      slug: 'cand-80',
      variations: [{ name: '80', lengthMm: 80, weightG: 10 }],
    });
    assert.equal(isLengthRangeOverlapping(target, cand80), true);

    // 最小値が 81mm -> 許容上限 80mm を超える (false)
    const cand81 = createMockLure({
      slug: 'cand-81',
      variations: [{ name: '81', lengthMm: 81, weightG: 10 }],
    });
    assert.equal(isLengthRangeOverlapping(target, cand81), false);

    // 最大値が 40mm -> 許容下限 40mm に重なる (true)
    const cand40 = createMockLure({
      slug: 'cand-40',
      variations: [{ name: '40', lengthMm: 40, weightG: 3 }],
    });
    assert.equal(isLengthRangeOverlapping(target, cand40), true);

    // 最大値が 39mm -> 許容下限 40mm 未満 (false)
    const cand39 = createMockLure({
      slug: 'cand-39',
      variations: [{ name: '39', lengthMm: 39, weightG: 2.5 }],
    });
    assert.equal(isLengthRangeOverlapping(target, cand39), false);
  });

  it('各スコア項目が正しく加算される', () => {
    const target = createMockLure({
      slug: 'target',
      brandId: 'brand-a',
      buoyancy: 'sinking',
      variations: [{ name: '50S', lengthMm: 50, weightG: 4.5 }],
      targetFish: ['yamame', 'iwana'],
      swimRange: ['mid'],
    });

    const fullMatchOtherBrand = createMockLure({
      slug: 'candidate',
      brandId: 'brand-b', // +1 (別メーカー)
      category: 'minnow', // +4 (同じ種別)
      buoyancy: 'sinking', // +2 (同じ浮力)
      variations: [{ name: '50S', lengthMm: 50, weightG: 4.5 }], // +2 (全長重なり) +2 (自重重なり)
      targetFish: ['yamame', 'iwana'], // +2 (共通2種)
      swimRange: ['mid'], // +1 (共通泳層)
    });

    assert.equal(calculateRelatedScore(target, fullMatchOtherBrand), 14);
  });
});
