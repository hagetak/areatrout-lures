import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAllBrands, getAllLures } from './data';
import { Brand, Lure } from './types';
import {
  SITE_NAME,
  SITE_URL,
  generateBrandJsonLd,
  generateLureJsonLd,
  generateWebSiteJsonLd,
} from './utils';

const sampleBrand: Brand = {
  id: 'test-brand',
  name: 'Test Brand',
  nameJa: 'テストブランド',
  country: 'JP',
  website: 'https://example.com/test-brand',
  description: 'テストブランドの説明文です。',
  priceRange: 'mid',
  slug: 'test-brand',
};

const sampleLure: Lure = {
  id: 'test-lure',
  brandId: 'test-brand',
  name: 'Test Minnow 50',
  nameJa: 'テストミノー50',
  category: 'minnow',
  buoyancy: 'sinking',
  bodyMaterial: 'plastic',
  targetFish: ['yamame', 'iwana'],
  slug: 'test-lure',
  variations: [
    {
      name: '50S',
      lengthMm: 50,
      weightG: 4.5,
      priceJpy: 1760,
    },
    {
      name: '50FS',
      lengthMm: 50,
      weightG: 5.2,
      priceJpy: undefined,
    },
    {
      name: '50HW',
      lengthMm: 50,
      weightG: 6.0,
      priceJpy: 1980,
    },
  ],
};

test('generateLureJsonLd: バリエーション価格から AggregateOffer を生成する', () => {
  const jsonLd = generateLureJsonLd(sampleLure, sampleBrand);
  assert.ok(jsonLd !== null);

  assert.equal(jsonLd['@context'], 'https://schema.org');
  assert.equal(jsonLd['@type'], 'Product');
  assert.equal(jsonLd.name, 'テストミノー50');
  assert.equal(jsonLd.url, `${SITE_URL}/lures/test-lure/`);
  assert.equal(jsonLd.sku, 'test-lure');
  assert.equal(jsonLd.category, 'エリアトラウト用ミノー');
  assert.equal(jsonLd.material, 'インジェクション (ABS)');
  assert.deepEqual(jsonLd.weight, {
    '@type': 'QuantitativeValue',
    minValue: 4.5,
    maxValue: 6,
    unitCode: 'GRM',
    unitText: 'g',
  });
  assert.deepEqual(jsonLd.additionalProperty, [
    { '@type': 'PropertyValue', name: '全長', value: 50, unitCode: 'MMT', unitText: 'mm' },
  ]);
  assert.deepEqual(jsonLd.brand, {
    '@type': 'Brand',
    name: 'テストブランド',
    url: `${SITE_URL}/brands/test-brand/`,
  });
  assert.equal('isRelatedTo' in jsonLd, false);
  assert.deepEqual(jsonLd.offers, {
    '@type': 'AggregateOffer',
    lowPrice: 1760,
    highPrice: 1980,
    priceCurrency: 'JPY',
    offerCount: 2,
    url: `${SITE_URL}/lures/test-lure/`,
  });
});

test('generateLureJsonLd: 全長が公表されていないスプーンは自重だけを出し、全長の項目を出さない', () => {
  const spoon: Lure = {
    ...sampleLure,
    category: 'spoon',
    bodyMaterial: 'metal',
    variations: [
      { name: '1.6g', weightG: 1.6, priceJpy: 660 },
      { name: '2.2g', weightG: 2.2, priceJpy: 660 },
    ],
  };
  const jsonLd = generateLureJsonLd(spoon, sampleBrand);
  assert.ok(jsonLd !== null);
  assert.equal(jsonLd.category, 'エリアトラウト用スプーン');
  assert.deepEqual(jsonLd.weight, {
    '@type': 'QuantitativeValue',
    minValue: 1.6,
    maxValue: 2.2,
    unitCode: 'GRM',
    unitText: 'g',
  });
  assert.equal('additionalProperty' in jsonLd, false);

  const single = generateLureJsonLd({ ...spoon, variations: [spoon.variations[0]] }, sampleBrand);
  assert.deepEqual(single?.weight, { '@type': 'QuantitativeValue', value: 1.6, unitCode: 'GRM', unitText: 'g' });
});

test('generateLureJsonLd: relatedLures が渡された場合は isRelatedTo を付与する', () => {
  const relatedLure: Lure = {
    ...sampleLure,
    id: 'related-1',
    slug: 'related-1',
    name: 'Related Minnow',
    nameJa: '関連ミノー',
  };
  const jsonLd = generateLureJsonLd(sampleLure, sampleBrand, [relatedLure]);
  assert.ok(jsonLd !== null);
  assert.deepEqual(jsonLd.isRelatedTo, [
    {
      '@type': 'Product',
      name: '関連ミノー',
      url: `${SITE_URL}/lures/related-1/`,
    },
  ]);
});

test('generateLureJsonLd: バリエーション価格が無ければ referencePriceJpy にフォールバックする', () => {
  const lureWithRefPrice: Lure = {
    ...sampleLure,
    referencePriceJpy: 1650,
    variations: [
      {
        name: '50S',
        lengthMm: 50,
        weightG: 4.5,
        priceJpy: undefined,
      },
    ],
  };

  const jsonLd = generateLureJsonLd(lureWithRefPrice, sampleBrand);
  assert.ok(jsonLd !== null);
  assert.deepEqual(jsonLd.offers, {
    '@type': 'AggregateOffer',
    lowPrice: 1650,
    highPrice: 1650,
    priceCurrency: 'JPY',
    offerCount: 1,
    url: `${SITE_URL}/lures/test-lure/`,
  });
});

test('generateLureJsonLd: 価格が一切無ければ null を返し、offers 無しの Product を出力しない', () => {
  const lureWithoutPrice: Lure = {
    ...sampleLure,
    referencePriceJpy: undefined,
    variations: [
      {
        name: '50S',
        lengthMm: 50,
        weightG: 4.5,
        priceJpy: undefined,
      },
      {
        name: '50FS',
        lengthMm: 50,
        weightG: 5.2,
        priceJpy: 0,
      },
    ],
  };

  assert.equal(generateLureJsonLd(lureWithoutPrice, sampleBrand), null);

  const lureWithEmptyVariations: Lure = {
    ...sampleLure,
    referencePriceJpy: undefined,
    variations: [],
  };
  assert.equal(generateLureJsonLd(lureWithEmptyVariations, sampleBrand), null);
});

test('generateLureJsonLd: 実データで Product を出力する場合は必ず AggregateOffer を持ち、availability を含まない', () => {
  const lures = getAllLures();
  const brands = getAllBrands();
  let emitted = 0;
  for (const lure of lures) {
    const brand = brands.find((b) => b.id === lure.brandId);
    if (!brand) continue;
    const ld = generateLureJsonLd(lure, brand);
    if (ld === null) continue;
    emitted++;
    assert.equal(ld['@type'], 'Product');
    assert.equal(ld.url, `${SITE_URL}/lures/${lure.slug}/`);
    assert.equal(ld.sku, lure.slug);
    // エリア版はどのルアーも自重を持つので、Product には必ず weight が付く
    const weight = ld.weight as Record<string, unknown>;
    assert.equal(weight?.['@type'], 'QuantitativeValue', `weight が無い: ${lure.slug}`);
    assert.equal(weight.unitCode, 'GRM');
    const offer = ld.offers as Record<string, unknown>;
    assert.ok(offer && typeof offer === 'object');
    assert.equal(offer['@type'], 'AggregateOffer');
    assert.equal(offer.priceCurrency, 'JPY');
    assert.equal(typeof offer.lowPrice, 'number');
    assert.ok((offer.lowPrice as number) > 0);
    assert.equal(typeof offer.highPrice, 'number');
    assert.ok((offer.highPrice as number) >= (offer.lowPrice as number));
    assert.equal('availability' in offer, false);
    assert.equal('shippingDetails' in offer, false);
    assert.equal('hasMerchantReturnPolicy' in offer, false);
  }
  assert.ok(emitted > 0);
});

test('generateBrandJsonLd: @type が Brand であり、undefined のキーを出力しない', () => {
  const brandJsonLd = generateBrandJsonLd(sampleBrand);

  assert.equal(brandJsonLd['@context'], 'https://schema.org');
  assert.equal(brandJsonLd['@type'], 'Brand');
  assert.equal(brandJsonLd.name, 'テストブランド');
  assert.equal(brandJsonLd.alternateName, 'Test Brand');
  assert.equal(brandJsonLd.url, 'https://example.com/test-brand');
  assert.equal(brandJsonLd.description, 'テストブランドの説明文です。');
  assert.equal('logo' in brandJsonLd, false);

  // nameJa と name が一致する場合（alternateName を出力しない）
  const sameNameBrand: Brand = {
    ...sampleBrand,
    name: 'DUO',
    nameJa: 'DUO',
    website: '',
  };
  const duoLd = generateBrandJsonLd(sameNameBrand);
  assert.equal(duoLd.name, 'DUO');
  assert.equal('alternateName' in duoLd, false);
  assert.equal('url' in duoLd, false);

  // nameJa が未設定の場合
  const noJaBrand: Brand = {
    ...sampleBrand,
    name: 'Custom',
    nameJa: undefined,
  };
  const noJaLd = generateBrandJsonLd(noJaBrand);
  assert.equal(noJaLd.name, 'Custom');
  assert.equal('alternateName' in noJaLd, false);

  // logo が指定されている場合（SITE_URL プレフィックス補完）
  const logoBrand: Brand = {
    ...sampleBrand,
    logo: '/images/brands/sample.png',
  };
  const logoLd = generateBrandJsonLd(logoBrand);
  assert.equal(logoLd.logo, `${SITE_URL}/images/brands/sample.png`);

  // 実データ（smith）の検証
  const smith = getAllBrands().find((b) => b.slug === 'smith')!;
  const smithLd = generateBrandJsonLd(smith);
  assert.equal(smithLd['@context'], 'https://schema.org');
  assert.equal(smithLd['@type'], 'Brand');
  assert.equal(smithLd.name, 'スミス');
  assert.equal(smithLd.alternateName, 'SMITH');
  assert.equal(smithLd.url, 'https://www.smith.jp/');
});

test('generateWebSiteJsonLd: WebSite の構造化データを生成する', () => {
  const websiteLd = generateWebSiteJsonLd();

  assert.deepEqual(websiteLd, {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    inLanguage: 'ja',
  });
});
