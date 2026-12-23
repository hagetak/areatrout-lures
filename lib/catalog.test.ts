import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  findBrands,
  findLures,
  formatBrandDetail,
  formatBrandList,
  formatLureDetail,
  formatLureList,
  searchCatalog,
} from './catalog';
import { getAllBrands, getAllLures } from './data';

describe('catalog (AI 向けのルアー・メーカー一覧)', () => {
  const lures = getAllLures();
  const brands = getAllBrands();
  const byId = new Map(brands.map((b) => [b.id, b]));

  test('一覧は全ルアー・全メーカーを 1 行ずつ載せ、元の JSON よりずっと小さい', () => {
    const list = formatLureList(lures, brands).split('\n').filter((l) => !l.startsWith('#'));
    assert.equal(list.length, lures.length);
    for (const l of lures) {
      assert.ok(list.some((line) => line.startsWith(`${l.slug} | `)), `${l.slug} が一覧に無い`);
    }
    const brandList = formatBrandList(brands, lures).split('\n').filter((l) => !l.startsWith('#'));
    assert.equal(brandList.length, brands.length);

    const json = fs.readFileSync(path.join(process.cwd(), 'data/lures.json'), 'utf8');
    assert.ok(formatLureList(lures, brands).length < json.length / 4, '一覧が lures.json の 1/4 を超えた');
  });

  test('一覧の各行は全サイズ（全長・自重）を省略しない（全長は公表分のみ）', () => {
    const lines = formatLureList(lures, brands).split('\n');
    for (const l of lures) {
      const line = lines.find((s) => s.startsWith(`${l.slug} | `))!;
      for (const v of l.variations) {
        // 全長は公表されているものだけ。自重は名前が「1.6g」のように自重そのものなら名前で兼ねる
        const length = v.lengthMm !== undefined ? ` ${v.lengthMm}mm` : '';
        const weight = v.name === `${v.weightG}g` ? '' : ` ${v.weightG}g`;
        assert.ok(line.includes(`${v.name}${length}${weight}`), `${l.slug} の ${v.name} が一覧に無い`);
      }
    }
  });

  test('詳細は data/lures.json のエントリを全項目そのまま出し、本文のパスを示す', () => {
    for (const l of lures) {
      const detail = formatLureDetail(l, byId.get(l.brandId));
      const json = detail.slice(detail.indexOf('\n{') + 1);
      assert.deepEqual(JSON.parse(json), l);
      const content = /# 本文: (\S+)/.exec(detail)![1];
      assert.equal(content, `data/content/lures/${l.slug}.json`);
    }
    for (const b of brands) {
      const detail = formatBrandDetail(b, lures);
      const start = detail.indexOf('\n{') + 1;
      const end = detail.indexOf('\n# このメーカーのルアー');
      assert.deepEqual(JSON.parse(detail.slice(start, end)), b);
      const content = /# 本文: (\S+)/.exec(detail)![1];
      assert.equal(content, `data/content/brands/${b.slug}.json`);
    }
  });

  test('検索: slug は完全一致を優先し、名前の一部・日本語名でも見つかる', () => {
    const l = lures[0];
    assert.deepEqual(findLures(l.slug, lures, brands), [l]);
    assert.ok(findLures(l.name.toLowerCase(), lures, brands).includes(l));
    if (l.nameJa) assert.ok(findLures(l.nameJa, lures, brands).includes(l));
    const b = brands[0];
    assert.deepEqual(findBrands(b.slug, brands), [b]);
    assert.deepEqual(findLures('存在しないルアー名xyz', lures, brands), []);
  });

  test('search はすべての語を含む行だけを返す（日本語のラベルでも引ける）', () => {
    const minnows = lures.filter((l) => l.category === 'minnow');
    const hits = searchCatalog(['ルアー |', 'ミノー'], lures, brands);
    assert.ok(hits.length >= minnows.length);
    assert.deepEqual(searchCatalog(['ミノー', '存在しない語xyz'], lures, brands), []);
  });
});
