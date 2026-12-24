import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { COLOR_ROTATION_STEPS, groupColorsByRotation } from './colors';
import { COLOR_TYPE_LABELS } from './labels';
import type { LureColor } from './types';

describe('lib/colors.ts', () => {
  test('ローテーションの目安はすべての系統を1回ずつ含む', () => {
    const types = COLOR_ROTATION_STEPS.map((s) => s.colorType);
    assert.equal(new Set(types).size, types.length);
    assert.deepEqual([...types].sort(), Object.keys(COLOR_TYPE_LABELS).sort());
    for (const step of COLOR_ROTATION_STEPS) assert.ok(step.hint.length > 0);
  });

  test('系統ごとにまとめ、目安の順に並べ、系統の中はデータの並びを保つ', () => {
    const colors: LureColor[] = [
      { name: 'オリーブ', colorType: 'dark' },
      { name: 'ゴールド', colorType: 'metallic' },
      { name: 'ピンク', colorType: 'appeal' },
      { name: 'ブラウン', colorType: 'dark' },
    ];
    const groups = groupColorsByRotation(colors);
    assert.deepEqual(
      groups.map((g) => g.colorType),
      ['appeal', 'metallic', 'dark']
    );
    assert.deepEqual(
      groups[2].colors.map((c) => c.name),
      ['オリーブ', 'ブラウン']
    );
  });

  test('色が無いときは空、知らない系統は「その他」にまとめる', () => {
    assert.deepEqual(groupColorsByRotation(undefined), []);
    assert.deepEqual(groupColorsByRotation([]), []);
    const groups = groupColorsByRotation([{ name: '謎', colorType: 'unknown' as never }]);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].colorType, 'other');
  });
});
