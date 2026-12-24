import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import rawGlossary from '../data/glossary.json';
import {
  GlossaryItem,
  buildGlossaryJsonLd,
  getAllGlossaryItems,
  getGlossaryItem,
  getKanaRow,
  groupGlossaryItemsByKana,
} from './glossary';
import { SITE_URL } from './utils';

describe('data/glossary.json データ検証', () => {
  const items = rawGlossary as GlossaryItem[];

  test('収録用語数が20〜30語の範囲内である', () => {
    assert.ok(
      items.length >= 20 && items.length <= 30,
      `用語数が範囲外です: ${items.length}語（20〜30語必要）`
    );
  });

  test('slug に重複がない', () => {
    const slugs = items.map((i) => i.slug);
    const uniqueSlugs = new Set(slugs);
    assert.equal(
      uniqueSlugs.size,
      slugs.length,
      `slug の重複があります: ${slugs.filter((s, idx) => slugs.indexOf(s) !== idx).join(', ')}`
    );
  });

  test('全アイテムで必須項目（slug, term, reading, short, body, related）が空でなく正しく定義されている', () => {
    for (const item of items) {
      assert.ok(typeof item.slug === 'string' && item.slug.trim().length > 0, `空の slug: ${JSON.stringify(item)}`);
      assert.match(item.slug, /^[a-z0-9-]+$/, `slug は英小文字・数字・ハイフンのみ: ${item.slug}`);

      assert.ok(typeof item.term === 'string' && item.term.trim().length > 0, `空の term (${item.slug})`);
      assert.ok(typeof item.reading === 'string' && item.reading.trim().length > 0, `空の reading (${item.slug})`);
      assert.match(item.reading, /^[ぁ-んー]+$/, `reading はひらがなのみ: ${item.slug} -> ${item.reading}`);

      assert.ok(typeof item.short === 'string' && item.short.trim().length > 0, `空の short (${item.slug})`);
      assert.ok(typeof item.body === 'string' && item.body.trim().length > 0, `空の body (${item.slug})`);

      assert.ok(Array.isArray(item.related), `related が配列ではない (${item.slug})`);
    }
  });

  test('related の参照切れがない（全ての related slug が用語集内に存在する）', () => {
    const validSlugs = new Set(items.map((i) => i.slug));

    for (const item of items) {
      for (const rel of item.related) {
        assert.ok(
          validSlugs.has(rel),
          `related に存在しない slug が指定されています: ${item.slug} -> ${rel}`
        );
      }
    }
  });

  test('related に自分自身の slug が含まれていない', () => {
    for (const item of items) {
      assert.ok(
        !item.related.includes(item.slug),
        `自己参照している related があります: ${item.slug}`
      );
    }
  });

  test('related に重複した slug が含まれていない', () => {
    for (const item of items) {
      const uniqueRelated = new Set(item.related);
      assert.equal(
        uniqueRelated.size,
        item.related.length,
        `related 内に重複があります: ${item.slug}`
      );
    }
  });
});

describe('lib/glossary.ts 関数検証', () => {
  test('getAllGlossaryItems は全アイテムを50音順（reading 基準）で返す', () => {
    const items = getAllGlossaryItems();
    assert.equal(items.length, rawGlossary.length);

    for (let i = 0; i < items.length - 1; i++) {
      const current = items[i].reading;
      const next = items[i + 1].reading;
      assert.ok(
        current.localeCompare(next, 'ja') <= 0,
        `50音順になっていません: "${items[i].term}" (${current}) > "${items[i + 1].term}" (${next})`
      );
    }
  });

  test('getGlossaryItem は正しいアイテムを返し、存在しない場合は undefined を返す', () => {
    const item = getGlossaryItem('dead-slow');
    assert.ok(item !== undefined);
    assert.equal(item?.term, 'デッドスロー');
    assert.equal(item?.reading, 'でっどすろー');

    const notFound = getGlossaryItem('non-existent-slug-xyz');
    assert.equal(notFound, undefined);
  });

  test('getKanaRow はひらがなから正しい行を返す', () => {
    assert.equal(getKanaRow('あぴーるからー'), 'あ行');
    assert.equal(getKanaRow('うぉぶりんぐ'), 'あ行');
    assert.equal(getKanaRow('くらんくべいと'), 'か行');
    assert.equal(getKanaRow('ぐろー'), 'か行');
    assert.equal(getKanaRow('すぷーん'), 'さ行');
    assert.equal(getKanaRow('でっどすろー'), 'た行');
    assert.equal(getKanaRow('とぅいっち'), 'た行');
    assert.equal(getKanaRow('なちゅらるからー'), 'な行');
    assert.equal(getKanaRow('ばーぶれす'), 'は行');
    assert.equal(getKanaRow('みのお'), 'ま行');
    assert.equal(getKanaRow('りふとあんどふぉーる'), 'ら行');
  });

  test('groupGlossaryItemsByKana は全アイテムを行ごとに漏れなくグループ化する', () => {
    const allItems = getAllGlossaryItems();
    const groups = groupGlossaryItemsByKana(allItems);

    assert.ok(groups.length > 0);

    let totalCount = 0;
    for (const group of groups) {
      assert.ok(group.items.length > 0, `空のグループが含まれています: ${group.row}`);
      assert.ok(typeof group.id === 'string' && group.id.startsWith('row-'));
      totalCount += group.items.length;
    }
    assert.equal(totalCount, allItems.length, '全アイテムの件数とグループ内の合計件数が一致しません');
  });

  test('buildGlossaryJsonLd は有効な DefinedTermSet 構造化データを生成する', () => {
    const allItems = getAllGlossaryItems();
    const jsonLd = buildGlossaryJsonLd(allItems) as Record<string, unknown>;

    assert.equal(jsonLd['@context'], 'https://schema.org');
    assert.equal(jsonLd['@type'], 'DefinedTermSet');
    assert.equal(jsonLd.name, 'エリアトラウト用語集');
    assert.ok(typeof jsonLd.url === 'string');

    const definedTerms = jsonLd.hasDefinedTerm as Array<Record<string, unknown>>;
    assert.ok(Array.isArray(definedTerms));
    assert.equal(definedTerms.length, allItems.length);

    const first = definedTerms[0];
    assert.equal(first['@type'], 'DefinedTerm');
    assert.ok(typeof first.name === 'string');
    assert.ok(typeof first.description === 'string');
    assert.ok(typeof first.url === 'string');
    assert.equal(first.inDefinedTermSet, `${SITE_URL}/glossary/`);
  });
});
