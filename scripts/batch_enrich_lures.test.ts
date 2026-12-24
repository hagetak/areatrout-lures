import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Brand, Lure, ReferenceSource } from '../lib/types';
import {
  applyFieldFindings,
  formatFieldReport,
  isAcceptableSource,
  missingFieldsOf,
  parseEnrichFields,
  selectFieldTargets,
  type FieldFindings,
} from './batch_enrich_lures';

const brand: Brand = {
  id: 'forest',
  name: 'Forest',
  nameJa: 'フォレスト',
  country: 'JP',
  website: 'https://www.forestjapan.com/',
  description: 'フォレスト',
  priceRange: 'mid',
  slug: 'forest',
};

const baseLure: Lure = {
  id: 'forest-miu',
  slug: 'forest-miu',
  brandId: 'forest',
  name: 'MIU',
  nameJa: 'ミュー',
  category: 'spoon',
  buoyancy: 'sinking',
  bodyMaterial: 'metal',
  targetFish: ['rainbow'],
  officialProductUrl: 'https://www.forestjapan.com/products/miu/',
  variations: [{ name: '1.5g', weightG: 1.5 }],
  referenceSources: [{ title: '既存の出典', url: 'https://example.com/old' }],
};

const OFFICIAL = 'https://www.forestjapan.com/products/miu/';
const grounded: ReferenceSource[] = [{ title: 'forestjapan.com', url: 'https://forestjapan.com/products/miu/' }];
const ALL = ['releaseYear', 'hookType', 'barbless', 'referencePriceJpy', 'colors'] as const;

const fullFindings = (sourceUrl: string | undefined): FieldFindings => ({
  releaseYear: { value: 2015, releaseDate: '2015-03', sourceUrl },
  hookType: { value: 'single', sourceUrl },
  barbless: { value: true, sourceUrl },
  referencePriceJpy: { value: 638, sourceUrl },
  colors: { value: [{ name: 'オリーブ', code: '01', colorType: 'natural' }], sourceUrl },
});

describe('parseEnrichFields', () => {
  it('--fields の値・--fields= 形式・環境変数を読み、重複を除く', () => {
    assert.deepEqual(parseEnrichFields(['--fields', 'releaseYear,hookType,hookType']), ['releaseYear', 'hookType']);
    assert.deepEqual(parseEnrichFields(['--fields=barbless, colors']), ['barbless', 'colors']);
    assert.deepEqual(parseEnrichFields([], 'referencePriceJpy'), ['referencePriceJpy']);
  });

  it('指定が無ければ null（既存のモードで動く）', () => {
    assert.equal(parseEnrichFields([]), null);
    assert.equal(parseEnrichFields([], '  '), null);
  });

  it('未対応の項目はエラーにする', () => {
    assert.throws(() => parseEnrichFields(['--fields', 'releaseYear,weight']), /weight/);
  });
});

describe('isAcceptableSource', () => {
  const hosts = ['forestjapan.com'];
  it('公式サイトで、今回の検索で実際に参照したサイトなら使う', () => {
    assert.equal(isAcceptableSource(OFFICIAL, hosts, grounded), true);
  });
  it('公式以外のサイト・検索で参照していないサイト・リダイレクト URL は使わない', () => {
    assert.equal(isAcceptableSource('https://shop.example.com/miu', hosts, grounded), false);
    assert.equal(isAcceptableSource(OFFICIAL, hosts, [{ title: 'x', url: 'https://blog.example.com/' }]), false);
    assert.equal(
      isAcceptableSource('https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', hosts, grounded),
      false
    );
    assert.equal(isAcceptableSource(undefined, hosts, grounded), false);
  });
});

describe('applyFieldFindings', () => {
  it('公式の出典がある値だけを空の項目に書き、出典を referenceSources に足す', () => {
    const { lure, rows, rejections } = applyFieldFindings(baseLure, brand, ALL, fullFindings(OFFICIAL), grounded);
    assert.equal(lure.releaseYear, 2015);
    assert.equal(lure.releaseDate, '2015-03');
    assert.equal(lure.hookType, 'single');
    assert.equal(lure.barbless, true);
    assert.equal(lure.referencePriceJpy, 638);
    assert.deepEqual(lure.colors, [{ name: 'オリーブ', code: '01', colorType: 'natural' }]);
    assert.equal(rows.length, 5);
    assert.ok(rows.every((r) => r.sourceUrl === OFFICIAL));
    assert.deepEqual(rejections, []);
    // 既存の出典は残し、同じ URL は 1 回だけ足す
    assert.deepEqual(
      lure.referenceSources?.map((r) => r.url),
      ['https://example.com/old', OFFICIAL]
    );
  });

  it('出典の無い値は書き込まない', () => {
    const { lure, rows, rejections } = applyFieldFindings(baseLure, brand, ALL, fullFindings(undefined), grounded);
    assert.deepEqual(rows, []);
    assert.equal(rejections.length, 5);
    assert.deepEqual(missingFieldsOf(lure, ALL), [...ALL]);
    assert.deepEqual(lure.referenceSources, baseLure.referenceSources);
    assert.equal(lure.lastUpdatedAt, baseLure.lastUpdatedAt);
  });

  it('出典が公式でない値・検索で参照していない公式 URL の値は書き込まない', () => {
    const shop = applyFieldFindings(baseLure, brand, ALL, fullFindings('https://shop.example.com/miu'), grounded);
    assert.deepEqual(shop.rows, []);
    const notGrounded = applyFieldFindings(baseLure, brand, ALL, fullFindings(OFFICIAL), []);
    assert.deepEqual(notGrounded.rows, []);
    assert.deepEqual(missingFieldsOf(notGrounded.lure, ALL), [...ALL]);
  });

  it('値が無い・形が不正な項目は書き込まない', () => {
    const findings: FieldFindings = {
      releaseYear: { value: 1800, sourceUrl: OFFICIAL },
      hookType: { value: 'quad', sourceUrl: OFFICIAL },
      barbless: { sourceUrl: OFFICIAL },
      referencePriceJpy: { value: 0, sourceUrl: OFFICIAL },
      colors: { value: [{ name: ' ', colorType: 'natural' }], sourceUrl: OFFICIAL },
    };
    const { lure, rows, rejections } = applyFieldFindings(baseLure, brand, ALL, findings, grounded);
    assert.deepEqual(rows, []);
    assert.equal(rejections.length, 5);
    assert.deepEqual(missingFieldsOf(lure, ALL), [...ALL]);
  });

  it('すでに値がある項目は上書きしない', () => {
    const filled: Lure = { ...baseLure, hookType: 'treble', barbless: false };
    const { lure, rows } = applyFieldFindings(filled, brand, ['hookType', 'barbless'], fullFindings(OFFICIAL), grounded);
    assert.equal(lure.hookType, 'treble');
    assert.equal(lure.barbless, false);
    assert.deepEqual(rows, []);
  });

  it('指定していない項目は書き込まない', () => {
    const { lure, rows } = applyFieldFindings(baseLure, brand, ['hookType'], fullFindings(OFFICIAL), grounded);
    assert.equal(lure.hookType, 'single');
    assert.equal(lure.releaseYear, undefined);
    assert.equal(lure.colors, undefined);
    assert.deepEqual(rows.map((r) => r.field), ['hookType']);
  });
});

describe('selectFieldTargets', () => {
  const lures: Lure[] = [
    { ...baseLure, slug: 'a', id: 'a', lastUpdatedAt: '2026-12-01T00:00:00Z' },
    { ...baseLure, slug: 'b', id: 'b', hookType: 'single', lastUpdatedAt: '2026-01-01T00:00:00Z' },
    { ...baseLure, slug: 'c', id: 'c', lastUpdatedAt: '2026-06-01T00:00:00Z' },
  ];
  it('指定項目が空のルアーを古い順に、上限件数まで選ぶ', () => {
    assert.deepEqual(selectFieldTargets(lures, [brand], ['hookType'], '', 10).map((l) => l.slug), ['c', 'a']);
    assert.deepEqual(selectFieldTargets(lures, [brand], ['hookType'], '', 1).map((l) => l.slug), ['c']);
  });
  it('TARGET_LURES があればそのルアーだけ（項目が埋まっていれば除く）', () => {
    assert.deepEqual(selectFieldTargets(lures, [brand], ['hookType'], 'b,a', 10).map((l) => l.slug), ['a']);
  });
});

describe('formatFieldReport', () => {
  it('ルアー・項目・値・出典の表を作る', () => {
    const { rows } = applyFieldFindings(baseLure, brand, ['hookType', 'referencePriceJpy'], fullFindings(OFFICIAL), grounded);
    assert.equal(
      formatFieldReport(rows),
      [
        '| ルアー | 項目 | 値 | 出典 |',
        '|---|---|---|---|',
        `| ミュー（\`forest-miu\`） | フック種別 | シングルフック | ${OFFICIAL} |`,
        `| ミュー（\`forest-miu\`） | 参考価格 | 638円 | ${OFFICIAL} |`,
      ].join('\n')
    );
    assert.equal(formatFieldReport([]), '書き込んだ値はありません。');
  });
});
