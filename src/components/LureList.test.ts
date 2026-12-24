import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from '@mui/material/styles';
import theme from '@/src/theme';
import { LureList, LureListView } from './LureList';
import type { BrandListItem, LureListItem } from '@/lib/listData';

const BRANDS: BrandListItem[] = [
  { id: 'smith', name: 'SMITH', nameJa: 'スミス', slug: 'smith', priceRange: 'mid', description: '' },
];

function createMockLures(count: number): LureListItem[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    const padded = String(n).padStart(3, '0');
    return {
      id: `lure-${padded}`,
      brandId: 'smith',
      name: `Test Minnow ${padded}`,
      nameJa: `テストミノー${padded}`,
      slug: `test-minnow-${padded}`,
      category: 'minnow',
      buoyancy: 'sinking',
      bodyMaterial: 'plastic',
      targetFish: ['yamame'],
      variations: [{ name: '50S', lengthMm: 50, weightG: 4.5 }],
    };
  });
}

function renderWithTheme(element: React.ReactElement): string {
  return renderToStaticMarkup(React.createElement(ThemeProvider, { theme }, element));
}

const NOOP = () => {};

describe('LureListView rendering', () => {
  test('0件のときは空状態メッセージと緩め方のヒントを表示する', () => {
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures: [],
        brands: BRANDS,
        page: 1,
        perPage: 25,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
      })
    );

    assert.match(html, /条件に合うエリアルアーが見つかりませんでした/);
    assert.match(html, /全長・自重のスライダーの範囲を広げる/);
    assert.doesNotMatch(html, /表示件数/);
    assert.doesNotMatch(html, /pagination navigation/);
    assert.doesNotMatch(html, /絞り込み条件をリセット/);
  });

  test('0件のとき onResetFilters があればリセットボタンを出す', () => {
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures: [],
        brands: BRANDS,
        page: 1,
        perPage: 25,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
        onResetFilters: NOOP,
      })
    );
    assert.match(html, /絞り込み条件をリセット/);
  });

  test('60件・25件表示の1ページ目では 1〜25件目と3ページ分のページャを描画する', () => {
    const lures = createMockLures(60);
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures,
        brands: BRANDS,
        page: 1,
        perPage: 25,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
      })
    );

    assert.match(html, /60件中 1〜25件を表示/);
    assert.match(html, /表示件数/);
    assert.match(html, /テストミノー001/);
    assert.match(html, /テストミノー025/);
    assert.doesNotMatch(html, /テストミノー026/);
    assert.match(html, /aria-label="pagination navigation"/);
    assert.match(html, /aria-label="page 1"[^>]*aria-current="page"|aria-current="page"[^>]*aria-label="page 1"/);
    assert.match(html, /aria-label="Go to page 3"/);
  });

  test('60件・25件表示の2ページ目では 26〜50件目を描画し、ページ2がアクティブになる', () => {
    const lures = createMockLures(60);
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures,
        brands: BRANDS,
        page: 2,
        perPage: 25,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
      })
    );

    assert.match(html, /60件中 26〜50件を表示/);
    assert.doesNotMatch(html, /テストミノー025/);
    assert.match(html, /テストミノー026/);
    assert.match(html, /テストミノー050/);
    assert.doesNotMatch(html, /テストミノー051/);
    assert.match(html, /aria-label="page 2"[^>]*aria-current="page"|aria-current="page"[^>]*aria-label="page 2"/);
  });

  test('50件表示では 1〜50件目を描画し、2ページ分のページャになる', () => {
    const lures = createMockLures(60);
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures,
        brands: BRANDS,
        page: 1,
        perPage: 50,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
      })
    );

    assert.match(html, /60件中 1〜50件を表示/);
    assert.match(html, /テストミノー050/);
    assert.doesNotMatch(html, /テストミノー051/);
    assert.match(html, /aria-label="Go to page 2"/);
    assert.doesNotMatch(html, /aria-label="Go to page 3"/);
  });

  test('100件表示で全件が1ページに収まる場合でも件数表示と表示件数セレクトは残り、ページャは非表示になる', () => {
    const lures = createMockLures(60);
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures,
        brands: BRANDS,
        page: 1,
        perPage: 100,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
      })
    );

    assert.match(html, /60件中 1〜60件を表示/);
    assert.match(html, /表示件数/);
    assert.match(html, /テストミノー001/);
    assert.match(html, /テストミノー060/);
    assert.doesNotMatch(html, /aria-label="pagination navigation"/);
  });

  test('範囲外のページ番号は最終ページにクランプして描画する', () => {
    const lures = createMockLures(60);
    const html = renderWithTheme(
      React.createElement(LureListView, {
        lures,
        brands: BRANDS,
        page: 99,
        perPage: 25,
        onPageChange: NOOP,
        onPerPageChange: NOOP,
      })
    );

    assert.match(html, /60件中 51〜60件を表示/);
    assert.match(html, /テストミノー051/);
    assert.match(html, /テストミノー060/);
    assert.match(html, /aria-label="page 3"[^>]*aria-current="page"|aria-current="page"[^>]*aria-label="page 3"/);
  });

  test('LureList（syncUrl=false）は既定の25件・1ページ目でレンダリングされる', () => {
    const lures = createMockLures(30);
    const html = renderWithTheme(
      React.createElement(LureList, {
        lures,
        brands: BRANDS,
        syncUrl: false,
      })
    );

    assert.match(html, /30件中 1〜25件を表示/);
    assert.match(html, /テストミノー025/);
    assert.doesNotMatch(html, /テストミノー026/);
  });
});
