import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ColorRotation } from './ColorRotation';
import type { LureColor } from '../../lib/types';

describe('ColorRotation', () => {
  test('系統ごとの見出しと色の見本を、目安の順に出す', () => {
    const colors: LureColor[] = [
      { name: 'オリーブ', colorType: 'dark', code: 'C01' },
      { name: 'ピンク', colorType: 'appeal' },
    ];
    const html = renderToStaticMarkup(React.createElement(ColorRotation, { colors }));
    assert.ok(html.includes('<h3'));
    assert.ok(html.indexOf('蛍光・派手系') < html.indexOf('地味系'));
    assert.ok(html.includes('[C01] オリーブ'));
    assert.ok(html.includes('1色'));
  });

  test('色が無いときは何も出さない', () => {
    const html = renderToStaticMarkup(React.createElement(ColorRotation, { colors: [] }));
    assert.equal(html, '');
  });
});
