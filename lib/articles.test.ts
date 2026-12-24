import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseArticle } from './articles';

const known = new Set(['a-spoon', 'b-spoon']);
const fm = (extra = '') =>
  `---\ntitle: テスト記事のタイトル\ndescription: 説明\npublishedAt: 2026-12-24\nrelatedLures: [a-spoon]\n${extra}---\n\n## 見出し\n\n本文\n`;

describe('parseArticle', () => {
  test('reads a valid draft', () => {
    const a = parseArticle('test-article', fm('draft: true\n'), known);
    assert.equal(a.draft, true);
    assert.deepEqual(a.relatedLures, ['a-spoon']);
  });

  test('rejects missing fields, bad dates and unknown lures', () => {
    assert.throws(() => parseArticle('x', fm().replace('title: テスト記事のタイトル\n', ''), known), /title/);
    assert.throws(() => parseArticle('x', fm().replace('2026-12-24', '2026/12/24'), known), /YYYY-MM-DD/);
    assert.throws(() => parseArticle('x', fm().replace('[a-spoon]', '[zzz]'), known), /unknown relatedLures/);
    assert.throws(() => parseArticle('x', fm() + '\n::lure[zzz]\n', known), /unknown embedded lure/);
    assert.throws(() => parseArticle('Bad_Slug', fm(), known), /kebab-case/);
  });
});
