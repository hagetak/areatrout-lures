import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSearchText, searchItems } from './search';
import { getSearchItems } from './data';
import type { SearchItem } from './types';

const mockItems: SearchItem[] = [
  {
    id: 'brand-smith',
    type: 'brand',
    title: 'SMITH',
    titleJa: 'スミス',
    subtitle: 'メーカー (JP)',
    slug: 'smith',
    url: '/brands/smith/',
    keywords: ['SMITH', 'スミス', 'smith', '国産', '定番'],
  },
  {
    id: 'lure-smith-d-contact',
    type: 'lure',
    title: 'D-Contact',
    titleJa: 'D-コンタクト',
    subtitle: 'SMITH',
    slug: 'smith-d-contact',
    url: '/lures/smith-d-contact/',
    keywords: ['D-Contact', 'D-コンタクト', 'smith-d-contact', 'SMITH', 'スミス', 'heavy-sinking', '定番', '激流対応'],
  },
  {
    id: 'lure-smith-d-incite',
    type: 'lure',
    title: 'D-Incite',
    titleJa: 'D-インサイト',
    subtitle: 'SMITH',
    slug: 'smith-d-incite',
    url: '/lures/smith-d-incite/',
    keywords: ['D-Incite', 'D-インサイト', 'smith-d-incite', 'SMITH', 'スミス', 'heavy-sinking', 'ヒラ打ち特化'],
  },
  {
    id: 'lure-smith-d-compact',
    type: 'lure',
    title: 'D-Compact',
    titleJa: 'D-コンパクト',
    subtitle: 'SMITH',
    slug: 'smith-d-compact',
    url: '/lures/smith-d-compact/',
    keywords: ['D-Compact', 'D-コンパクト', 'smith-d-compact', 'SMITH', 'スミス', 'heavy-sinking'],
  },
  {
    id: 'lure-smith-panish',
    type: 'lure',
    title: 'Panish',
    titleJa: 'パニッシュ',
    subtitle: 'SMITH',
    slug: 'smith-panish',
    url: '/lures/smith-panish/',
    keywords: ['Panish', 'パニッシュ', 'smith-panish', 'SMITH', 'スミス', 'floating'],
  },
  {
    id: 'lure-smith-bt-minnow',
    type: 'lure',
    title: 'BT Minnow',
    titleJa: 'BTミノー',
    subtitle: 'SMITH',
    slug: 'smith-bt-minnow',
    url: '/lures/smith-bt-minnow/',
    keywords: ['BT Minnow', 'BTミノー', 'smith-bt-minnow', 'SMITH', 'スミス', 'sinking'],
  },
  {
    id: 'brand-duo',
    type: 'brand',
    title: 'DUO',
    titleJa: 'デュオ',
    subtitle: 'メーカー (JP)',
    slug: 'duo',
    url: '/brands/duo/',
    keywords: ['DUO', 'デュオ', 'duo', '国産'],
  },
  {
    id: 'lure-duo-spearhead-ryuki',
    type: 'lure',
    title: 'Spearhead Ryuki',
    titleJa: 'スピアヘッド リュウキ',
    subtitle: 'DUO',
    slug: 'duo-spearhead-ryuki',
    url: '/lures/duo-spearhead-ryuki/',
    keywords: [
      'Spearhead Ryuki',
      'スピアヘッド リュウキ',
      'duo-spearhead-ryuki',
      'DUO',
      'デュオ',
      'sinking',
      '定番',
      'コスパ優秀',
      '初心者おすすめ',
    ],
  },
];

describe('normalizeSearchText', () => {
  test('converts full-width alphanumerics to half-width', () => {
    assert.equal(normalizeSearchText('Ｄ－Ｃｏｎｔａｃｔ ５０'), 'd-contact 50');
    assert.equal(normalizeSearchText('１２３４５'), '12345');
  });

  test('converts hiragana to katakana', () => {
    assert.equal(normalizeSearchText('りゅうき'), 'リュウキ');
    assert.equal(normalizeSearchText('すぴあへっど'), 'スピアヘッド');
  });

  test('converts to lowercase and trims whitespace', () => {
    assert.equal(normalizeSearchText('  Spearhead Ryuki  '), 'spearhead ryuki');
  });
});

describe('searchItems', () => {
  test('returns empty array when query is empty or whitespace', () => {
    assert.deepEqual(searchItems(mockItems, ''), []);
    assert.deepEqual(searchItems(mockItems, '   '), []);
  });

  test('limits results to at most 5 items', () => {
    // "smith" matches brand + 5 lures = 6 candidates
    const results = searchItems(mockItems, 'smith', 5);
    assert.equal(results.length, 5);
  });

  test('matches brand exact/prefix match with highest priority', () => {
    const results = searchItems(mockItems, 'smith', 5);
    assert.equal(results[0].id, 'brand-smith');
    assert.equal(results[0].type, 'brand');
  });

  test('matches phonetic hiragana to katakana', () => {
    const results = searchItems(mockItems, 'りゅうき', 5);
    assert.equal(results.length, 1);
    assert.equal(results[0].id, 'lure-duo-spearhead-ryuki');
  });

  test('matches Japanese title characters', () => {
    const results = searchItems(mockItems, 'D-コンタクト', 5);
    assert.equal(results.length, 1);
    assert.equal(results[0].id, 'lure-smith-d-contact');
  });

  test('matches multi-token queries', () => {
    const results = searchItems(mockItems, 'duo ryuki', 5);
    assert.equal(results.length, 1);
    assert.equal(results[0].id, 'lure-duo-spearhead-ryuki');
  });

  test('handles queries with no match gracefully', () => {
    const results = searchItems(mockItems, 'nonexistent lure xyz', 5);
    assert.deepEqual(results, []);
  });

  test('matches items by keiryu tag keyword', () => {
    const results = searchItems(mockItems, '激流対応', 5);
    assert.ok(results.length > 0);
    assert.equal(results[0].id, 'lure-smith-d-contact');
  });

  test('integrates cleanly with live getSearchItems()', () => {
    const liveItems = getSearchItems();
    assert.ok(liveItems.length >= 4);
    const results = searchItems(liveItems, 'はいばーすと', 5);
    assert.ok(results.some((item) => item.slug === 'valkein-hi-burst'));
  });

  test('matches lures by release year query (e.g. 2022, 2024年)', () => {
    const liveItems = getSearchItems();
    const res2022 = searchItems(liveItems, '2022', 5);
    assert.ok(res2022.some((item) => item.slug === 'alfred-guillotine'));

    const res2024 = searchItems(liveItems, '2024年', 5);
    assert.ok(res2024.some((item) => item.slug === 'mukai-quick-25sr'));
  });
});
