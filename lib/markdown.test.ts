import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { extractEmbedSlugs, extractFaqs, inlineToText, parseInline, parseMarkdown } from './markdown';

describe('markdown', () => {
  test('parses headings, paragraphs and lists', () => {
    const blocks = parseMarkdown('## 見出し\n\n本文1行目\n続き\n\n- a\n- b\n\n### 小見出し\n段落');
    assert.deepEqual(
      blocks.map((b) => b.type),
      ['heading', 'paragraph', 'list', 'heading', 'paragraph']
    );
    assert.equal(blocks[1].type === 'paragraph' && inlineToText(blocks[1].children), '本文1行目続き');
  });

  test('keeps only safe links and never parses raw HTML', () => {
    const nodes = parseInline('[内部](/lures/a/) [危険](javascript:alert(1)) <b>x</b>');
    assert.equal(nodes.filter((n) => n.type === 'link').length, 1);
    assert.match(inlineToText(nodes), /<b>x<\/b>/);
  });

  test('reads lure embeds and ignores malformed ones', () => {
    const blocks = parseMarkdown('::compare[a,b]\n\n::lure[c]\n\n::lures[d,e,f]\n\n::lure[a,b]\n\n::compare[a]');
    assert.deepEqual(
      blocks.map((b) => b.type),
      ['compare', 'lure', 'lureGrid', 'paragraph', 'paragraph']
    );
    assert.deepEqual(extractEmbedSlugs(blocks), ['a', 'b', 'c', 'd', 'e', 'f']);
  });

  test('extracts FAQs under the FAQ heading', () => {
    const blocks = parseMarkdown('## よくある質問 (FAQ)\n\n### Q: 重さは？\n\nA: 1.6g です。');
    assert.deepEqual(extractFaqs(blocks), [{ question: '重さは？', answer: '1.6g です。' }]);
  });
});
