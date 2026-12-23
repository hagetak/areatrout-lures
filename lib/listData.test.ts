import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Brand, Lure } from './types';
import { resolveAmazonUrl, resolveRakutenUrl } from './affiliate';
import { toBrandListItem, toLureListItem, toLureListItems } from './listData';
import { getAllBrands, getAllLures } from './data';

const lure: Lure = {
  id: 'smith-test',
  brandId: 'smith',
  name: 'Test Minnow',
  nameJa: 'テストミノー',
  category: 'minnow',
  buoyancy: 'sinking',
  bodyMaterial: 'plastic',
  targetFish: ['yamame'],
  slug: 'smith-test',
  officialProductUrl: 'https://example.com/test',
  variations: [
    {
      name: '50S',
      lengthMm: 50,
      weightG: 4.5,
      priceJpy: 1800,
      officialLink: 'https://example.com/test',
      amazonLink: 'https://www.amazon.co.jp/s?k=SMITH+%E3%83%86%E3%82%B9%E3%83%88%E3%83%9F%E3%83%8E%E3%83%BC+50S',
      rakutenLink: 'https://hb.afl.rakuten.co.jp/custom-link',
    },
  ],
  colors: [{ name: 'ヤマメ', colorType: 'natural' }],
  referenceSources: [{ title: '公式', url: 'https://example.com/test' }],
  lastUpdatedAt: '2026-01-01',
};

test('一覧で使わない項目を落とす', () => {
  const item = toLureListItem(lure, 'SMITH') as Record<string, unknown>;
  assert.equal(item.colors, undefined);
  assert.equal(item.referenceSources, undefined);
  assert.equal(item.lastUpdatedAt, undefined);
  const v = (item.variations as Record<string, unknown>[])[0];
  assert.equal(v.priceJpy, undefined);
});

test('一覧で使う項目は残す', () => {
  const item = toLureListItem(lure, 'SMITH');
  assert.equal(item.slug, 'smith-test');
  assert.equal(item.name, 'Test Minnow');
  assert.equal(item.nameJa, 'テストミノー');
  assert.equal(item.variations[0].lengthMm, 50);
  assert.equal(item.variations[0].weightG, 4.5);
});

test('購入リンクは自動の検索 URL と同じなら落とし、違えば残す（カードのリンク先は変わらない）', () => {
  const item = toLureListItem(lure, 'SMITH');
  const v = item.variations[0];
  assert.equal(v.amazonLink, undefined);
  assert.equal(v.rakutenLink, 'https://hb.afl.rakuten.co.jp/custom-link');
  assert.equal(v.officialLink, undefined); // 製品 URL と同じ
  const name = lure.nameJa!;
  assert.equal(resolveAmazonUrl(v, 'SMITH', name), resolveAmazonUrl(lure.variations[0], 'SMITH', name));
  assert.equal(resolveRakutenUrl(v, 'SMITH', name), resolveRakutenUrl(lure.variations[0], 'SMITH', name));
});

test('収録データ全件で、カードの購入リンクが変換前と同じになる', () => {
  const brands = getAllBrands();
  const lures = getAllLures();
  const names = new Map(brands.map((b: Brand) => [b.id, b.name]));
  const items = toLureListItems(lures, brands);
  lures.forEach((l, i) => {
    const brandName = names.get(l.brandId) || l.brandId;
    const name = l.nameJa || l.name;
    l.variations.forEach((v, j) => {
      const s = items[i].variations[j];
      assert.equal(resolveAmazonUrl(s, brandName, name), resolveAmazonUrl(v, brandName, name));
      assert.equal(resolveRakutenUrl(s, brandName, name), resolveRakutenUrl(v, brandName, name));
      // 空文字と undefined はどちらもボタンを出さないので同じ扱い
      assert.equal(s.officialLink || items[i].officialProductUrl || undefined, v.officialLink || l.officialProductUrl || undefined);
    });
  });
  assert.ok(!JSON.stringify(items).includes('"colors"'));
});

test('メーカーは絞り込みに使う項目だけにする', () => {
  const brand = getAllBrands()[0];
  const item = toBrandListItem(brand) as Record<string, unknown>;
  assert.deepEqual(Object.keys(item).sort(), ['description', 'id', 'name', 'nameJa', 'priceRange', 'slug'].filter((k) => item[k] !== undefined).sort());
});
