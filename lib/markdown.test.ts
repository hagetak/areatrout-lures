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

  test('omits single-line, multi-line, and inline HTML comments', () => {
    const md = [
      '前の段落。',
      '',
      '<!-- 一次体験: ここにメモ -->',
      '',
      '次の<!-- 途中のコメント -->段落。',
      '',
      '<!--',
      '複数行の',
      'コメント',
      '-->',
      '',
      '最後の段落。',
    ].join('\n');
    const blocks = parseMarkdown(md);
    assert.deepEqual(
      blocks.map((b) => (b.type === 'paragraph' ? inlineToText(b.children) : b.type)),
      ['前の段落。', '次の段落。', '最後の段落。']
    );
  });

  test('does not swallow text on unclosed HTML comment', () => {
    const blocks = parseMarkdown('前の文\n\n<!-- 閉じないコメント\n\n次の段落');
    assert.equal(blocks.length, 3);
    assert.equal(blocks[1].type === 'paragraph' && inlineToText(blocks[1].children), '<!-- 閉じないコメント');
    assert.equal(blocks[2].type === 'paragraph' && inlineToText(blocks[2].children), '次の段落');
  });

  test('strips HTML comments in parseInline directly while keeping raw HTML tags escaped as text', () => {
    const nodes = parseInline('本文<!-- 秘密メモ -->と<b>強調</b>');
    assert.equal(inlineToText(nodes), '本文と<b>強調</b>');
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
