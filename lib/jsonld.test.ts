import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFaqJsonLd,
  buildItemListJsonLd,
  generateBrandListJsonLd,
  generateBrandLuresItemListJsonLd,
  generateLureListJsonLd,
  generateRelatedLuresItemListJsonLd,
  serializeJsonLd,
} from './jsonld';
import { Brand, Lure } from './types';
import { SITE_URL } from './utils';

test('serializeJsonLd は script 要素を抜けられる文字をエスケープする', () => {
  const out = serializeJsonLd({ name: '</script><script>alert(1)</script>& ' });
  assert.ok(!out.includes('<'));
  assert.ok(!out.includes('>'));
  assert.ok(!out.includes('&'));
  assert.ok(!out.includes(' '));
  assert.deepEqual(JSON.parse(out), { name: '</script><script>alert(1)</script>& ' });
});

test('buildFaqJsonLd は FAQ が無ければ null', () => {
  assert.equal(buildFaqJsonLd([]), null);
  const ld = buildFaqJsonLd([{ question: 'Q', answer: 'A' }]);
  assert.equal(ld?.['@type'], 'FAQPage');
});

const sampleBrand: Brand = {
  id: 'forest',
  name: 'Forest',
  nameJa: 'フォレスト',
  country: 'JP',
  website: 'https://example.com',
  description: 'フォレストの説明です。',
  priceRange: 'mid',
  slug: 'forest',
};

const makeLure = (overrides: Partial<Lure>): Lure => ({
  id: 'miu',
  brandId: 'forest',
  name: 'MIU',
  nameJa: 'ミュー',
  category: 'spoon',
  buoyancy: 'sinking',
  bodyMaterial: 'metal',
  targetFish: ['rainbow'],
  slug: 'forest-miu',
  variations: [{ name: '1.5g', weightG: 1.5 }],
  ...overrides,
});

test('buildItemListJsonLd: Schema.org 準拠の ItemList 構造化データを生成する', () => {
  const ld = buildItemListJsonLd({
    name: 'テストリスト',
    url: `${SITE_URL}/test-list/`,
    description: 'テスト説明文',
    itemListElement: [
      { name: 'アイテム1', url: `${SITE_URL}/item1/` },
      { name: 'アイテム2', url: `${SITE_URL}/item2/`, description: '詳細2' },
    ],
  });

  assert.equal(ld['@context'], 'https://schema.org');
  assert.equal(ld['@type'], 'ItemList');
  assert.equal(ld.name, 'テストリスト');
  assert.equal(ld.url, `${SITE_URL}/test-list/`);
  assert.equal(ld.description, 'テスト説明文');
  assert.equal(ld.numberOfItems, 2);

  const elements = ld.itemListElement as Record<string, unknown>[];
  assert.equal(elements.length, 2);
  assert.deepEqual(elements[0], {
    '@type': 'ListItem',
    position: 1,
    name: 'アイテム1',
    url: `${SITE_URL}/item1/`,
  });
  assert.deepEqual(elements[1], {
    '@type': 'ListItem',
    position: 2,
    name: 'アイテム2',
    url: `${SITE_URL}/item2/`,
    description: '詳細2',
  });
});

test('generateLureListJsonLd: 全ルアー一覧用 ItemList を生成する', () => {
  const ld = generateLureListJsonLd([makeLure({ image: '/images/lures/forest-miu.jpg' })]);
  assert.equal(ld['@type'], 'ItemList');
  assert.equal(ld.name, 'エリアトラウトルアー一覧');
  assert.equal(ld.url, `${SITE_URL}/lures/`);
  assert.equal(ld.numberOfItems, 1);
  const elements = ld.itemListElement as Record<string, unknown>[];
  assert.equal(elements[0].name, 'ミュー');
  assert.equal(elements[0].url, `${SITE_URL}/lures/forest-miu/`);
  assert.equal(elements[0].image, `${SITE_URL}/images/lures/forest-miu.jpg`);
});

test('generateBrandListJsonLd: メーカー一覧用 ItemList を生成する', () => {
  const ld = generateBrandListJsonLd([sampleBrand]);
  assert.equal(ld['@type'], 'ItemList');
  assert.equal(ld.name, 'エリアトラウトルアーメーカー一覧');
  assert.equal(ld.url, `${SITE_URL}/brands/`);
  assert.equal(ld.numberOfItems, 1);
  const elements = ld.itemListElement as Record<string, unknown>[];
  assert.equal(elements[0].name, 'フォレスト');
  assert.equal(elements[0].url, `${SITE_URL}/brands/forest/`);
  assert.equal(elements[0].description, 'フォレストの説明です。');
});

test('generateBrandLuresItemListJsonLd: メーカー詳細のルアー一覧用 ItemList を生成する', () => {
  const ld = generateBrandLuresItemListJsonLd(sampleBrand, [makeLure({})]);
  assert.equal(ld['@type'], 'ItemList');
  assert.equal(ld.name, 'フォレストのエリアトラウトルアー一覧');
  assert.equal(ld.url, `${SITE_URL}/brands/forest/`);
  assert.equal(ld.numberOfItems, 1);
  const elements = ld.itemListElement as Record<string, unknown>[];
  assert.equal('image' in elements[0], false);
});

test('generateRelatedLuresItemListJsonLd: 関連ルアー用 ItemList を生成する（0件時はnull）', () => {
  const lure = makeLure({ nameJa: undefined });
  assert.equal(generateRelatedLuresItemListJsonLd(lure, []), null);

  const related = [makeLure({ id: 'chaser', name: 'Chaser', nameJa: 'チェイサー', slug: 'forest-chaser' })];
  const ld = generateRelatedLuresItemListJsonLd(lure, related);
  assert.ok(ld !== null);
  assert.equal(ld['@type'], 'ItemList');
  assert.equal(ld.name, 'MIUと比較されやすいエリアトラウトルアー');
  assert.equal(ld.url, `${SITE_URL}/lures/forest-miu/`);
  assert.equal(ld.numberOfItems, 1);
  const elements = ld.itemListElement as Record<string, unknown>[];
  assert.equal(elements[0].url, `${SITE_URL}/lures/forest-chaser/`);
});
