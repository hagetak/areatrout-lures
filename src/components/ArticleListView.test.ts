import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ArticleListItem,
  ArticleListView,
  collectPopularTags,
  countArticlesByType,
  filterArticles,
} from './ArticleListView';

const sampleArticles: ArticleListItem[] = [
  {
    slug: 'hi-burst-vs-miu-spoon-spec',
    title: 'ハイバーストとミューの違いを徹底比較',
    description: 'エリア定番スプーン2枚のスペックと使い分け',
    publishedAt: '2026-12-25',
    type: 'versus',
    tags: ['スプーン', '放流'],
    relatedLureNames: ['ハイバースト', 'ミュー'],
    readingMinutes: 5,
    draft: false,
  },
  {
    slug: 'dead-slow-midday-tough-cranks',
    title: '日中のスレた時間帯に効くデッドスロークランク',
    description: '低活性マスに口を使わせるスローシンキングの選び方',
    publishedAt: '2026-12-24',
    type: 'best-for',
    tags: ['クランク', 'デッドスロー'],
    relatedLureNames: ['ちびパニクラ', 'クーガ'],
    readingMinutes: 6,
    draft: false,
  },
  {
    slug: 'spoon-weight-rotation-guide',
    title: 'スプーンの重さローテーションの仕組みと選び方',
    description: '放流直後の2g台からマイクロまでの切り替えを解説',
    publishedAt: '2026-12-23',
    type: 'category',
    tags: ['スプーン', 'ローテーション'],
    relatedLureNames: ['ノア'],
    readingMinutes: 4,
    draft: false,
  },
];

describe('ArticleListView helpers', () => {
  test('filterArticles filters by type, tag, and multi-token search query including lure names', () => {
    assert.equal(filterArticles(sampleArticles, { type: 'all', tag: null, query: '' }).length, 3);
    assert.deepEqual(
      filterArticles(sampleArticles, { type: 'versus', tag: null, query: '' }).map((a) => a.slug),
      ['hi-burst-vs-miu-spoon-spec']
    );
    assert.deepEqual(
      filterArticles(sampleArticles, { type: 'all', tag: 'デッドスロー', query: '' }).map((a) => a.slug),
      ['dead-slow-midday-tough-cranks']
    );
    assert.deepEqual(
      filterArticles(sampleArticles, { type: 'all', tag: null, query: 'ノア 解説' }).map((a) => a.slug),
      ['spoon-weight-rotation-guide']
    );
    assert.equal(filterArticles(sampleArticles, { type: 'versus', tag: 'デッドスロー', query: '' }).length, 0);
  });

  test('countArticlesByType and collectPopularTags summarize counts accurately', () => {
    assert.deepEqual(countArticlesByType(sampleArticles), {
      versus: 1,
      'best-for': 1,
      category: 1,
    });
    const popular = collectPopularTags(sampleArticles, 2);
    assert.equal(popular[0].tag, 'スプーン');
    assert.equal(popular[0].count, 2);
    assert.equal(popular.length, 2);
  });

  test('renders article cards with type badges, reading time, and related lure names', () => {
    const html = renderToStaticMarkup(React.createElement(ArticleListView, { articles: sampleArticles }));
    assert.ok(html.includes('ハイバーストとミューの違いを徹底比較'));
    assert.ok(html.includes('モデル比較'));
    assert.ok(html.includes('約5分'));
    assert.ok(html.includes('ちびパニクラ'));
    assert.ok(html.includes('3 件中 1〜3 件を表示'));
  });

  test('renders empty preparation message when there are no articles', () => {
    const html = renderToStaticMarkup(React.createElement(ArticleListView, { articles: [] }));
    assert.ok(html.includes('記事は準備中です。'));
  });
});
