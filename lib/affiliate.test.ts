import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLureSearchQuery,
  resolveAmazonUrl,
  resolveRakutenUrl,
  withAmazonTag,
  EXTERNAL_LINK_REL,
  AFFILIATE_LINK_REL,
} from './affiliate';
import type { LureVariation } from './types';

describe('buildLureSearchQuery', () => {
  test('メーカー名・ルアー名・バリエーション名を連結する', () => {
    assert.equal(buildLureSearchQuery('SMITH', 'D-Contact', '50S'), 'SMITH D-Contact 50S');
  });

  test('ルアー名がメーカー名で始まる場合は重複させない（大文字小文字・空白差を吸収）', () => {
    assert.equal(buildLureSearchQuery('ITO.CRAFT', 'ITO.CRAFT Emishi', '50S'), 'ITO.CRAFT Emishi 50S');
    assert.equal(buildLureSearchQuery('D-3 Custom', 'd-3custom Dahlia', '45S'), 'd-3custom Dahlia 45S');
  });

  test('standard / default / 空文字のバリエーション名は省略する', () => {
    assert.equal(buildLureSearchQuery('SMITH', 'D-Contact', 'standard'), 'SMITH D-Contact');
    assert.equal(buildLureSearchQuery('SMITH', 'D-Contact', 'Default'), 'SMITH D-Contact');
    assert.equal(buildLureSearchQuery('SMITH', 'D-Contact', '   '), 'SMITH D-Contact');
    assert.equal(buildLureSearchQuery('SMITH', 'D-Contact'), 'SMITH D-Contact');
  });

  test('前後の空白をトリムして組み立てる', () => {
    assert.equal(buildLureSearchQuery('  DUO  ', '  リュウキ  ', ' 45S '), 'DUO リュウキ 45S');
  });
});

describe('withAmazonTag', () => {
  test('amazon.co.jp の URL に tag パラメーターを付与・上書きする', () => {
    assert.equal(
      withAmazonTag('https://www.amazon.co.jp/dp/B001234567', 'keiryu-lure-22'),
      'https://www.amazon.co.jp/dp/B001234567?tag=keiryu-lure-22'
    );
    assert.equal(
      withAmazonTag('https://amazon.co.jp/s?k=D-Contact&tag=old-22', 'keiryu-lure-22'),
      'https://amazon.co.jp/s?k=D-Contact&tag=keiryu-lure-22'
    );
  });

  test('タグが空のときは既存パラメーターを変更せず返す', () => {
    assert.equal(
      withAmazonTag('https://www.amazon.co.jp/s?k=D-Contact', ''),
      'https://www.amazon.co.jp/s?k=D-Contact'
    );
  });

  test('Amazon 以外のドメインは変更しない（末尾一致の偽ドメインも含む）', () => {
    assert.equal(
      withAmazonTag('https://search.rakuten.co.jp/search/mall/D-Contact/', 'keiryu-lure-22'),
      'https://search.rakuten.co.jp/search/mall/D-Contact/'
    );
    assert.equal(
      withAmazonTag('https://not-amazon.co.jp/dp/B001234567', 'keiryu-lure-22'),
      'https://not-amazon.co.jp/dp/B001234567'
    );
  });

  test('空文字や不正な URL でも例外を投げない', () => {
    assert.equal(withAmazonTag('', 'keiryu-lure-22'), '');
    assert.equal(withAmazonTag('  ', 'keiryu-lure-22'), '');
    assert.equal(withAmazonTag('not a url', 'keiryu-lure-22'), 'not a url');
  });
});

describe('resolveAmazonUrl', () => {
  const baseVariation: LureVariation = {
    name: '50S',
    lengthMm: 50,
    weightG: 4.5,
  };

  test('有効な10桁 ASIN を最優先し、大文字正規化して /dp/ URL を返す', () => {
    const v: LureVariation = {
      ...baseVariation,
      asin: ' b00123abcd ',
      amazonLink: 'https://www.amazon.co.jp/s?k=fallback',
    };
    assert.equal(
      resolveAmazonUrl(v, 'SMITH', 'D-Contact', 'keiryu-lure-22'),
      'https://www.amazon.co.jp/dp/B00123ABCD?tag=keiryu-lure-22'
    );
    assert.equal(
      resolveAmazonUrl(v, 'SMITH', 'D-Contact', ''),
      'https://www.amazon.co.jp/dp/B00123ABCD'
    );
  });

  test('不正な ASIN は無視して既存 amazonLink → 検索 URL へフォールバックする', () => {
    const v: LureVariation = {
      ...baseVariation,
      asin: 'INVALID',
      amazonLink: 'https://www.amazon.co.jp/s?k=SMITH+D-Contact+50S',
    };
    assert.equal(
      resolveAmazonUrl(v, 'SMITH', 'D-Contact', 'keiryu-lure-22'),
      'https://www.amazon.co.jp/s?k=SMITH+D-Contact+50S&tag=keiryu-lure-22'
    );
  });

  test('ASIN も amazonLink もない場合は検索 URL を組み立ててタグを付与する', () => {
    const url = resolveAmazonUrl(baseVariation, 'SMITH', 'D-コンタクト', 'keiryu-lure-22');
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://www.amazon.co.jp');
    assert.equal(parsed.pathname, '/s');
    assert.equal(parsed.searchParams.get('k'), 'SMITH D-コンタクト 50S');
    assert.equal(parsed.searchParams.get('tag'), 'keiryu-lure-22');

    const untagged = new URL(resolveAmazonUrl(undefined, 'SMITH', 'D-Contact', ''));
    assert.equal(untagged.searchParams.get('k'), 'SMITH D-Contact');
    assert.equal(untagged.searchParams.get('tag'), null);
  });
});

describe('resolveRakutenUrl', () => {
  test('既存 rakutenLink があればトリムして優先返却する', () => {
    const v: LureVariation = {
      name: '50S',
      lengthMm: 50,
      weightG: 4.5,
      rakutenLink: '  https://hb.afl.rakuten.co.jp/ichiba/item-123  ',
    };
    assert.equal(
      resolveRakutenUrl(v, 'SMITH', 'D-Contact'),
      'https://hb.afl.rakuten.co.jp/ichiba/item-123'
    );
  });

  test('rakutenLink が未設定または空白のみの場合は楽天検索 URL にフォールバックする', () => {
    const v: LureVariation = { name: '50S', lengthMm: 50, weightG: 4.5, rakutenLink: '   ' };
    assert.equal(
      resolveRakutenUrl(v, 'SMITH', 'D-コンタクト'),
      `https://search.rakuten.co.jp/search/mall/${encodeURIComponent('SMITH D-コンタクト 50S')}/`
    );
    assert.equal(
      resolveRakutenUrl(undefined, 'DUO', 'リュウキ'),
      `https://search.rakuten.co.jp/search/mall/${encodeURIComponent('DUO リュウキ')}/`
    );
  });
});

describe('EXTERNAL_LINK_REL & AFFILIATE_LINK_REL', () => {
  test('EXTERNAL_LINK_REL は noopener と noreferrer を含む', () => {
    assert.equal(EXTERNAL_LINK_REL, 'noopener noreferrer');
  });

  test('AFFILIATE_LINK_REL は noopener, noreferrer, sponsored をすべて含む', () => {
    assert.equal(AFFILIATE_LINK_REL, 'noopener noreferrer sponsored');
    for (const token of ['noopener', 'noreferrer', 'sponsored']) {
      assert.ok(AFFILIATE_LINK_REL.split(' ').includes(token), token);
    }
  });
});
