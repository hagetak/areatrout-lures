import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from '@mui/material/styles';
import theme from '@/src/theme';
import { LureSearchForm } from './LureSearchForm';
import { useLureFilter } from '../hooks/useLureFilter';
import type { BrandListItem, LureListItem } from '@/lib/listData';
import { toLureListItem } from '@/lib/listData';
import { getAllBrands, getAllLures } from '@/lib/data';

const BRANDS: BrandListItem[] = [
  { id: 'forest', name: 'Forest', nameJa: 'フォレスト', slug: 'forest', priceRange: 'mid', description: '' },
];

function lure(n: number, releaseYear?: number): LureListItem {
  return {
    id: `l${n}`,
    brandId: 'forest',
    name: `Test ${n}`,
    slug: `test-${n}`,
    category: 'spoon',
    buoyancy: 'sinking',
    bodyMaterial: 'metal',
    targetFish: ['rainbow'],
    variations: [{ name: '1.5g', lengthMm: 25, weightG: 1.5 }],
    ...(releaseYear ? { releaseYear } : {}),
  } as LureListItem;
}

function Harness({ lures, brands }: { lures: LureListItem[]; brands: BrandListItem[] }) {
  const { filters, handlers } = useLureFilter(lures, brands);
  return React.createElement(LureSearchForm, { filters, handlers, hideSliders: true });
}

const render = (lures: LureListItem[], brands: BrandListItem[] = BRANDS) =>
  renderToStaticMarkup(React.createElement(ThemeProvider, { theme }, React.createElement(Harness, { lures, brands })));

describe('LureSearchForm 発売年フィルター', () => {
  test('発売年のあるルアーが半分以上なら、年代ごとにまとめて件数つきで出す', () => {
    const lures = [lure(1, 2026), lure(2, 2024), lure(3, 2024), lure(4, 2018), lure(5, 1998), lure(6)];
    const html = render(lures);
    assert.match(html, /年代別に絞り込む/);
    assert.match(html, /2020年代/);
    assert.match(html, /\(3件\)/);
    assert.match(html, /2010年代/);
    assert.match(html, /1990年代以前/);
    // 最新の年代だけ開いている
    assert.match(html, /2026年 \(1\)/);
    assert.match(html, /2024年 \(2\)/);
    assert.doesNotMatch(html, /2018年 \(1\)/);
  });

  test('発売年のあるルアーが半分未満なら、発売年フィルターを出さない', () => {
    const lures = [lure(1, 2026), lure(2), lure(3), lure(4)];
    const html = render(lures);
    assert.doesNotMatch(html, /年代別に絞り込む/);
    assert.doesNotMatch(html, /発売年をクリア/);
    assert.doesNotMatch(html, /開始年/);
  });

  test('今のデータでは発売年フィルターが出ない', () => {
    const brands = getAllBrands();
    const brandName = new Map(brands.map((b) => [b.id, b.name]));
    const lures = getAllLures().map((l) => toLureListItem(l, brandName.get(l.brandId) || l.brandId));
    const brandItems: BrandListItem[] = brands.map((b) => ({
      id: b.id,
      name: b.name,
      nameJa: b.nameJa,
      slug: b.slug,
      priceRange: b.priceRange,
      description: b.description,
    }));
    const html = render(lures, brandItems);
    assert.doesNotMatch(html, /年代別に絞り込む/);
  });
});
