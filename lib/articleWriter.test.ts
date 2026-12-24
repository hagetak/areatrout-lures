import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseArticle } from './articles';
import { extractFaqs } from './markdown';
import {
  ArticleDraft,
  TopicIdea,
  applyRevision,
  assembleArticle,
  buildTopicPrompt,
  embedLines,
  findStyleIssues,
  isPublishCommand,
  normalizeTopics,
  publishArticle,
  sanitizeBody,
} from './articleWriter';
import { ArticleBrief } from './articleBrief';

const known = {
  lures: new Set(['a-spoon', 'b-spoon', 'c-spoon', 'd-spoon']),
  brands: new Set(['acme']),
};

const idea = (over: Partial<TopicIdea>): TopicIdea => ({
  slug: 'a-vs-b',
  type: 'versus',
  title: 'Aスプーン と Bスプーン の違いを重さと形で比べる',
  targetQuery: 'A B 比較',
  intent: '2枚で迷っている人',
  angle: '硬さの違い',
  lureSlugs: ['a-spoon', 'b-spoon'],
  ...over,
});

describe('normalizeTopics', () => {
  test('keeps valid ideas and renames clashing slugs', () => {
    const { briefs, rejected } = normalizeTopics(
      [idea({}), idea({ slug: 'A VS B', lureSlugs: ['a-spoon', 'c-spoon'] })],
      known,
      [],
      { limit: 5 }
    );
    assert.equal(rejected.length, 0);
    assert.deepEqual(
      briefs.map((b) => b.slug),
      ['a-vs-b', 'a-vs-b-2']
    );
    assert.ok(briefs.every((b) => b.style));
    assert.notEqual(briefs[0].style!.structure, briefs[1].style!.structure);
  });

  test('drops unknown lures and rejects ideas that no longer validate', () => {
    const { briefs, rejected } = normalizeTopics([idea({ lureSlugs: ['a-spoon', 'zzz'] })], known, [], { limit: 5 });
    assert.equal(briefs.length, 0);
    assert.equal(rejected.length, 1);
  });

  test('rejects the same lure set as an existing article or another idea', () => {
    const { briefs, rejected } = normalizeTopics(
      [idea({}), idea({ slug: 'b-vs-a', lureSlugs: ['b-spoon', 'a-spoon'] })],
      known,
      [{ slug: 'old', title: 'old', relatedLures: ['c-spoon', 'd-spoon'] }],
      { limit: 5 }
    );
    assert.equal(briefs.length, 1);
    assert.equal(rejected[0].slug, 'b-vs-a');
  });

  test('respects excludeSlugs and limit', () => {
    const { briefs } = normalizeTopics(
      [idea({}), idea({ slug: 'x', lureSlugs: ['c-spoon', 'd-spoon'] })],
      known,
      [],
      { limit: 1, excludeSlugs: ['a-vs-b'] }
    );
    assert.deepEqual(
      briefs.map((b) => b.slug),
      ['a-vs-b-2']
    );
  });
});

describe('buildTopicPrompt', () => {
  test('includes the theme, count and existing articles', () => {
    const p = buildTopicPrompt({
      count: 10,
      theme: '放流直後',
      catalogLines: ['a-spoon | A'],
      brandLines: ['acme | Acme'],
      existing: [{ slug: 'old', title: '古い記事', relatedLures: [] }],
    });
    assert.match(p, /ちょうど 10 本/);
    assert.match(p, /放流直後/);
    assert.match(p, /古い記事/);
  });
});

describe('sanitizeBody', () => {
  test('removes syntax the site cannot render', () => {
    const out = sanitizeBody(
      ['## 大見出し', '> 心の声', '1. 番号', '| a | b |', '::compare[a-spoon,b-spoon]', '[外部](https://example.com) と [内部](/lures/a-spoon/)'].join('\n')
    );
    assert.match(out, /^### 大見出し/m);
    assert.match(out, /^心の声/m);
    assert.match(out, /^- 番号/m);
    assert.doesNotMatch(out, /\|/);
    assert.doesNotMatch(out, /::compare/);
    assert.match(out, /外部 と \[内部\]\(\/lures\/a-spoon\/\)/);
  });
});

const brief: ArticleBrief = {
  slug: 'a-vs-b',
  type: 'versus',
  title: 'Aスプーン と Bスプーン の違いを重さと形で比べる',
  targetQuery: 'A B 比較',
  intent: '迷っている人',
  lureSlugs: ['a-spoon', 'b-spoon'],
  priority: 90,
  sources: ['manual'],
};

const draft: ArticleDraft = {
  title: 'Aスプーン と Bスプーン、重さで選ぶならどっち？',
  description: '説明, カンマ入り "引用"',
  intro: '休日の朝、ルアーケースを眺めながら調べました。',
  sections: [
    { heading: '結論', body: '結論から言うと、スレた時間帯なら A です。' },
    { heading: '浮力の違い', body: '- A は 1.0g\n- B は 2.2g' },
    { heading: 'さいごに', body: '参考になれば嬉しいです。' },
  ],
  faqs: [{ q: 'Q: 初心者は？', a: 'A: A が無難です。' }],
  tags: ['比較', '浮力'],
  embedAfterSection: 0,
  experienceSlot: { sectionIndex: 1, hint: '実際に両方を巻いたときの差 --' },
};

describe('assembleArticle', () => {
  const md = assembleArticle({ brief, draft, publishedAt: '2026-12-24', model: 'gemini-3.8-flash', dataVersion: 'abcd1234' });

  test('produces an article the site parser accepts, as a draft', () => {
    const a = parseArticle('a-vs-b', md, known.lures);
    assert.equal(a.draft, true);
    assert.deepEqual(a.relatedLures, ['a-spoon', 'b-spoon']);
    assert.equal(a.description, '説明, カンマ入り ”引用”');
  });

  test('inserts embeds after the chosen section and one experience marker', () => {
    assert.deepEqual(embedLines(md), ['::compare[a-spoon,b-spoon]']);
    assert.ok(md.indexOf('::compare') > md.indexOf('## 結論') && md.indexOf('::compare') < md.indexOf('## 浮力の違い'));
    assert.equal((md.match(/<!-- 一次体験/g) ?? []).length, 1);
    assert.doesNotMatch(md, /-- -->/);
  });

  test('writes FAQs in the format extractFaqs reads', () => {
    const a = parseArticle('a-vs-b', md, known.lures);
    assert.deepEqual(extractFaqs(a.blocks), [{ question: '初心者は？', answer: 'A が無難です。' }]);
  });

  test('applyRevision keeps draft, dates and lures', () => {
    const revised = applyRevision(md, {
      title: '新しいタイトルで AとB のスプーンを比べてみた',
      description: '新しい説明',
      tags: ['比較'],
      body: '---\ntitle: x\n---\n## 新しい本文\n\n本文です。',
      summary: '直しました',
    });
    const a = parseArticle('a-vs-b', revised, known.lures);
    assert.equal(a.title, '新しいタイトルで AとB のスプーンを比べてみた');
    assert.equal(a.draft, true);
    assert.equal(a.publishedAt, '2026-12-24');
    assert.deepEqual(a.relatedLures, ['a-spoon', 'b-spoon']);
    assert.match(revised, /^## 新しい本文/m);
    assert.doesNotMatch(revised, /title: x/);
  });
});

describe('findStyleIssues', () => {
  test('flags AI phrases, forbidden claims and claimed experience', () => {
    const kinds = findStyleIssues('---\ntitle: t\n---\n圧倒的です。3,980円。3ヶ月使い込んだ結果、最強。').map((f) => f.kind);
    assert.ok(kinds.includes('ai-phrase'));
    assert.ok(kinds.includes('forbidden'));
    assert.ok(kinds.includes('experience'));
  });

  test('flags made-up fishing results', () => {
    const kinds = findStyleIssues('---\ntitle: t\n---\nこのスプーンで連発しました。').map((f) => f.kind);
    assert.ok(kinds.includes('experience'));
  });

  test('does not flag ordinary text', () => {
    assert.deepEqual(findStyleIssues('---\ntitle: t\n---\n正直、私なら A を選びます。'), []);
  });
});

describe('isPublishCommand & publishArticle', () => {
  test('matches /publish command at start of comment only', () => {
    assert.equal(isPublishCommand('/publish'), true);
    assert.equal(isPublishCommand('  /publish  '), true);
    assert.equal(isPublishCommand('/publish\n確認しました'), true);
    assert.equal(isPublishCommand('/publish ok'), true);
    assert.equal(isPublishCommand('/publisher'), false);
    assert.equal(isPublishCommand('あとで /publish します'), false);
    assert.equal(isPublishCommand('/skip'), false);
  });

  test('switches draft to false, updates dates, and strips experience marker', () => {
    const md = assembleArticle({ brief, draft, publishedAt: '2026-12-20', model: 'gemini-3.8-flash', dataVersion: 'abcd1234' });
    const res = publishArticle(md, { date: '2026-12-25' });
    assert.equal(res.changed, true);
    assert.equal(res.wasDraft, true);
    assert.equal(res.removedExperienceMarkers, 1);
    assert.doesNotMatch(res.markdown, /<!--\s*一次体験/);

    const parsed = parseArticle('a-vs-b', res.markdown, known.lures);
    assert.equal(parsed.draft, false);
    assert.equal(parsed.publishedAt, '2026-12-25');
    assert.equal(parsed.reviewedAt, '2026-12-25');
  });

  test('keeps publishedAt when article is already published', () => {
    const already = [
      '---',
      'title: "テスト記事"',
      'description: "説明文です"',
      'publishedAt: 2026-12-10',
      'tags: [比較]',
      'relatedLures: [a-spoon, b-spoon]',
      'featured: false',
      'draft: false',
      '---',
      '',
      '## 見出し',
      '',
      '本文です。',
      '',
    ].join('\n');
    const res = publishArticle(already, { date: '2026-12-25' });
    const parsed = parseArticle('a-vs-b', res.markdown, known.lures);
    assert.equal(res.wasDraft, false);
    assert.equal(res.removedExperienceMarkers, 0);
    assert.equal(parsed.publishedAt, '2026-12-10');
    assert.equal(parsed.reviewedAt, '2026-12-25');
  });
});
