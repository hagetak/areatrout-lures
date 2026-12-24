import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from '@mui/material/styles';
import theme from '@/src/theme';
import { LureCard } from './LureCard';
import type { LureListItem } from '@/lib/listData';

const render = (lure: LureListItem) =>
  renderToStaticMarkup(React.createElement(ThemeProvider, { theme }, React.createElement(LureCard, { lure, brandName: 'Forest' })));

const spoon = {
  id: 'forest-miu',
  brandId: 'forest',
  name: 'MIU',
  nameJa: 'ミュー',
  slug: 'forest-miu',
  category: 'spoon',
  buoyancy: 'sinking',
  bodyMaterial: 'metal',
  targetFish: ['rainbow'],
  variations: [
    { name: '1.4g', lengthMm: 25, weightG: 1.4 },
    { name: '2.2g', lengthMm: 28, weightG: 2.2 },
  ],
} as unknown as LureListItem;

describe('LureCard', () => {
  test('画像と「詳細を見る」から詳細ページへ進める', () => {
    const html = render(spoon);
    assert.match(html, /aria-label="ミュー の詳細を見る"/);
    const links = html.match(/href="\/lures\/forest-miu\/?"/g) ?? [];
    assert.ok(links.length >= 3, `詳細へのリンクが足りない: ${links.length}`);
    assert.ok(html.includes('詳細を見る'));
  });

  test('スプーンのカードは重さと展開数を目立たせ、購入・公式のボタンもある', () => {
    const html = render(spoon);
    for (const text of ['重さ', '展開', '2サイズ', 'Amazon', '楽天']) assert.ok(html.includes(text), `「${text}」が無い`);
  });
});
