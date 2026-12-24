import fs from 'node:fs';
import path from 'node:path';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  getBrandPageContent,
  getLurePageContent,
  hasBrandPageContent,
  hasLurePageContent,
  normalizeBrandPageContent,
  normalizeLurePageContent,
  splitParagraphs,
} from './content';
import { getAllBrands, getAllLures } from './data';

describe('normalizeLurePageContent', () => {
  test('欠けた・型の違うフィールドを安全な既定値にする', () => {
    const c = normalizeLurePageContent({
      catchHeadline: '  見出し  ',
      overviewParagraph: 123,
      recommendedFor: ['a', '', 1, ' b '],
      faqs: [{ question: 'Q', answer: 'A' }, { question: 'Q only' }, null],
    });
    assert.equal(c.catchHeadline, '見出し');
    assert.equal(c.overviewParagraph, '');
    assert.deepEqual(c.recommendedFor, ['a', 'b']);
    assert.deepEqual(c.cautions, []);
    assert.deepEqual(c.faqs, [{ question: 'Q', answer: 'A' }]);
  });

  test('オブジェクト以外は空のコンテンツになる', () => {
    for (const raw of [null, 'text', [1, 2], 42]) {
      const c = normalizeLurePageContent(raw);
      assert.equal(c.catchHeadline, '');
      assert.deepEqual(c.faqs, []);
    }
  });
});

describe('normalizeBrandPageContent', () => {
  test('features は title と detail が揃ったものだけ残す', () => {
    const c = normalizeBrandPageContent({ features: [{ title: 'T', detail: 'D' }, { title: 'T' }] });
    assert.deepEqual(c.features, [{ title: 'T', detail: 'D' }]);
  });
});

test('splitParagraphs は空行で段落に分割する', () => {
  assert.deepEqual(splitParagraphs('a\n\nb\n  \nc'), ['a', 'b', 'c']);
  assert.deepEqual(splitParagraphs(''), []);
});

describe('get*PageContent', () => {
  test('不正なスラッグ（パストラバーサル等）は読み込まない', () => {
    assert.equal(getLurePageContent('../lures'), null);
    assert.equal(getLurePageContent('Smith D'), null);
    assert.equal(getBrandPageContent('../../package'), null);
  });

  test('存在しないスラッグは null', () => {
    assert.equal(getLurePageContent('does-not-exist'), null);
  });

  test('data/content の全ファイルが読み込め、対応するルアー/メーカーが存在する', () => {
    const lureSlugs = new Set(getAllLures().map((l) => l.slug));
    const brandSlugs = new Set(getAllBrands().map((b) => b.slug));
    for (const slug of lureSlugs) {
      // 例外を投げない（JSON が壊れていない）こと
      getLurePageContent(slug);
    }
    for (const slug of brandSlugs) {
      getBrandPageContent(slug);
    }
    // 本文ファイルは、対応するルアー/メーカーが存在するものだけ置く（孤立したファイルを残さない）
    const dir = path.join(process.cwd(), 'data/content');
    for (const f of fs.readdirSync(path.join(dir, 'lures')).filter((n) => n.endsWith('.json'))) {
      assert.ok(lureSlugs.has(f.replace(/\.json$/, '')), `対応するルアーが無い本文: lures/${f}`);
    }
    for (const f of fs.readdirSync(path.join(dir, 'brands')).filter((n) => n.endsWith('.json'))) {
      assert.ok(brandSlugs.has(f.replace(/\.json$/, '')), `対応するメーカーが無い本文: brands/${f}`);
    }
  });
});

describe('has*PageContent', () => {
  test('不正なスラッグ（パストラバーサル等）は false', () => {
    assert.equal(hasLurePageContent('../lures'), false);
    assert.equal(hasLurePageContent('Smith D'), false);
    assert.equal(hasBrandPageContent('../../package'), false);
  });

  test('存在しないスラッグは false', () => {
    assert.equal(hasLurePageContent('does-not-exist'), false);
    assert.equal(hasBrandPageContent('does-not-exist'), false);
  });

  test('本文ファイルが存在する場合は true を返し、削除後は false に戻る', () => {
    const dummySlug = 'test-temp-lure-sample';
    const filePath = path.join(process.cwd(), 'data', 'content', 'lures', `${dummySlug}.json`);
    try {
      assert.equal(hasLurePageContent(dummySlug), false);
      fs.writeFileSync(filePath, JSON.stringify({ overviewParagraph: 'テスト' }), 'utf8');
      assert.equal(hasLurePageContent(dummySlug), true);
    } finally {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    assert.equal(hasLurePageContent(dummySlug), false);
  });
});
