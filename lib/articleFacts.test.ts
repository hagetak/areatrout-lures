import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildFactPack, splitLureLine, variationClaims } from './articleFacts';
import { getAllBrands, getAllLures } from './data';

describe('splitLureLine', () => {
  test('splits catalog line parts into named fields', () => {
    const f = splitLureLine('a | A | ミノー・シンキング・バルサ | 魚: ヤマメ | サイズ: 50S 50mm 4g | 2019年 | 6色');
    assert.equal(f['種類・浮力・素材'], 'ミノー・シンキング・バルサ');
    assert.equal(f['魚'], 'ヤマメ');
    assert.equal(f['サイズ'], '50S 50mm 4g');
    assert.equal(f['発売年'], '2019年');
    assert.equal(f['色数'], '6色');
  });
});

describe('buildFactPack (real data)', () => {
  const lures = getAllLures();
  const brands = getAllBrands();
  const [a, b] = lures;

  test('has a claim for every size of the target lures and no prices', () => {
    const pack = buildFactPack({ slug: 'x', type: 'versus', lureSlugs: [a.slug, b.slug] }, lures, brands);
    for (const c of variationClaims(a)) assert.ok(pack.allowedClaims.includes(c));
    assert.ok(pack.comparisons && pack.comparisons.length > 0);
    assert.ok(pack.allowedClaims.every((c) => !/円/.test(c)));
    assert.equal(pack.stats?.['収録ルアー数'], lures.length);
    assert.match(pack.dataVersion, /^[0-9a-f]{8}$/);
  });

  test('ignores unknown slugs', () => {
    const pack = buildFactPack({ slug: 'x', type: 'best-for', lureSlugs: ['no-such-lure', a.slug] }, lures, brands);
    assert.equal(pack.lures.length, 1);
  });
});
