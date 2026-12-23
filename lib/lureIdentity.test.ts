import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Brand, Lure } from './types';
import {
  findDuplicateLures,
  findSameSeriesLure,
  findSameSeriesLureByQuery,
  normalizeIdentityKey,
  seriesKey,
} from './lureIdentity';
import { CATEGORY_LABELS } from './labels';

const brands: Pick<Brand, 'id' | 'name' | 'nameJa'>[] = [
  { id: 'smith', name: 'SMITH', nameJa: 'スミス' },
  { id: 'zipbaits', name: 'ZipBaits', nameJa: 'ジップベイツ' },
  { id: 'shimano', name: 'SHIMANO', nameJa: 'シマノ' },
  { id: 'megabass', name: 'Megabass', nameJa: 'メガバス' },
];

const lure = (brandId: string, slug: string, name: string, nameJa?: string) => ({ brandId, slug, name, nameJa });

test('seriesKey はサイズ枝番と末尾の minnow を除く', () => {
  assert.equal(seriesKey(normalizeIdentityKey('Blues Ride 45S')), 'bluesride');
  assert.equal(seriesKey(normalizeIdentityKey('Sugar Minnow Bottom Twitcher 42ES')), 'sugarminnowbottomtwitcher');
  assert.equal(seriesKey(normalizeIdentityKey('Solist 40DD')), 'solist');
  assert.equal(seriesKey(normalizeIdentityKey('Cardiff Pinspot Minnow')), 'cardiffpinspot');
  // 数字だけになる名前は削りすぎない
  assert.equal(seriesKey(normalizeIdentityKey('55')), '55');
  assert.equal(seriesKey(normalizeIdentityKey('X-55')), 'x');
});

test('サイズ枝番違い・ブランド名の重複・日本語名の一致を同一シリーズと判定する', () => {
  const existing = [
    lure('zipbaits', 'zipbaits-rigge', 'Rigge', 'リッジ'),
    lure('shimano', 'shimano-cardiff-pinspot', 'Cardiff Pinspot', 'カーディフ ピンスポット'),
    lure('smith', 'smith-d-incite', 'D-INCITE', 'D-インサイト'),
  ];
  assert.equal(findSameSeriesLure(lure('zipbaits', 'zipbaits-rigge-70', 'Rigge 70'), existing, brands)?.slug, 'zipbaits-rigge');
  assert.equal(
    findSameSeriesLure(lure('zipbaits', 'zipbaits-zipbaits-rigge', 'ZipBaits Rigge'), existing, brands)?.slug,
    'zipbaits-rigge'
  );
  assert.equal(
    findSameSeriesLure(lure('smith', 'smith-d-insight', 'D-Insight', 'D-インサイト 44'), existing, brands)?.slug,
    'smith-d-incite'
  );
});

test('別シリーズは同一と判定しない', () => {
  const existing = [
    lure('zipbaits', 'zipbaits-rigge', 'Rigge', 'リッジ'),
    lure('smith', 'smith-d-contact', 'D-Contact', 'D-コンタクト'),
  ];
  assert.equal(findSameSeriesLure(lure('zipbaits', 'zipbaits-rigge-deep', 'Rigge Deep', 'リッジディープ'), existing, brands), undefined);
  assert.equal(findSameSeriesLure(lure('smith', 'smith-d-compact', 'D-Compact', 'D-コンパクト'), existing, brands), undefined);
  // 別メーカーの同名ルアーは別物
  assert.equal(findSameSeriesLure(lure('megabass', 'megabass-rigge', 'Rigge'), existing, brands), undefined);
});

test('Discover の候補文字列（メーカー名 シリーズ名）から既存シリーズを見つける', () => {
  const existing = [lure('shimano', 'shimano-cardiff-pinspot', 'Cardiff Pinspot', 'カーディフ ピンスポット')];
  assert.equal(findSameSeriesLureByQuery('Shimano Cardiff Pinspot Minnow 50S', existing, brands)?.slug, 'shimano-cardiff-pinspot');
  assert.equal(findSameSeriesLureByQuery('シマノ カーディフ ピンスポット', existing, brands)?.slug, 'shimano-cardiff-pinspot');
  assert.equal(findSameSeriesLureByQuery('Shimano Cardiff Refrain', existing, brands), undefined);
});

test('収録データに同一シリーズの重複がない', () => {
  const root = process.cwd();
  const lures = (JSON.parse(fs.readFileSync(path.join(root, 'data/lures.json'), 'utf-8')) as { lures: Lure[] }).lures;
  const allBrands = (JSON.parse(fs.readFileSync(path.join(root, 'data/brands.json'), 'utf-8')) as { brands: Brand[] }).brands;
  assert.deepEqual(findDuplicateLures(lures, allBrands), []);
  const slugs = lures.map((l) => l.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'slug が重複している');
});

test('収録データはエリアトラウトの対象カテゴリ（スプーン・プラグ・バイブ）のみ', () => {
  const root = process.cwd();
  const lures = (JSON.parse(fs.readFileSync(path.join(root, 'data/lures.json'), 'utf-8')) as { lures: Lure[] }).lures;
  assert.deepEqual(
    lures.filter((l) => !Object.hasOwn(CATEGORY_LABELS, l.category)).map((l) => l.slug),
    []
  );
});
