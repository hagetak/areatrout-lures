import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getCardSpecs } from './cardSpecs';
import type { LureListItem } from './listData';

const base = { id: 'x', brandId: 'forest', name: 'X', slug: 'x', bodyMaterial: 'metal', targetFish: ['rainbow'] } as const;

describe('lib/cardSpecs.ts', () => {
  test('スプーンは重さと展開数を先に出す', () => {
    const spoon = {
      ...base,
      category: 'spoon',
      buoyancy: 'sinking',
      variations: [
        { name: '1.4g', lengthMm: 25, weightG: 1.4 },
        { name: '2.2g', lengthMm: 28, weightG: 2.2 },
      ],
    } as unknown as LureListItem;
    const specs = getCardSpecs(spoon, spoon.variations);
    assert.deepEqual(specs.map((s) => s.label), ['重さ', '展開', '種類', '浮力']);
    assert.match(specs[0].value, /1\.4/);
    assert.equal(specs[1].value, '2サイズ');
  });

  test('プラグは全長・重さ・泳層・浮力', () => {
    const crank = {
      ...base,
      category: 'crankbait',
      buoyancy: 'floating',
      bodyMaterial: 'plastic',
      swimRange: ['surface', 'shallow'],
      variations: [{ name: 'MR', lengthMm: 30, weightG: 2.5 }],
    } as unknown as LureListItem;
    const specs = getCardSpecs(crank, crank.variations);
    assert.deepEqual(specs.map((s) => s.label), ['全長', '重さ', '泳層', '浮力']);
    assert.ok(specs[2].value.includes('・'), `泳層: ${specs[2].value}`);
    assert.ok(specs.length <= 4);
  });
});
