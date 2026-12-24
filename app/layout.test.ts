import { describe, test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import RootLayout, { getCloudflareBeaconToken } from './layout';

const BEACON = 'static.cloudflareinsights.com/beacon.min.js';

/** 要素の木の中から、src に BEACON を含むものを探す（描画はしない） */
function findBeacon(node: React.ReactNode): React.ReactElement | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findBeacon(child);
      if (found) return found;
    }
    return null;
  }
  if (!React.isValidElement(node)) return null;
  const props = node.props as { src?: string; children?: React.ReactNode };
  if (typeof props.src === 'string' && props.src.includes(BEACON)) return node;
  return findBeacon(props.children);
}

describe('app/layout.tsx - Cloudflare Web Analytics', () => {
  const original = process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;
  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;
    else process.env.NEXT_PUBLIC_CF_BEACON_TOKEN = original;
  });
  const render = () => RootLayout({ children: React.createElement('div', null, 'x') });

  test('変数が無い・空白だけのときはビーコンを出さない', () => {
    delete process.env.NEXT_PUBLIC_CF_BEACON_TOKEN;
    assert.equal(getCloudflareBeaconToken(), '');
    assert.equal(findBeacon(render()), null);
    process.env.NEXT_PUBLIC_CF_BEACON_TOKEN = '   ';
    assert.equal(findBeacon(render()), null);
  });

  test('変数があるときはトークン付きでビーコンを出す', () => {
    process.env.NEXT_PUBLIC_CF_BEACON_TOKEN = 'token-123';
    const el = findBeacon(render());
    assert.ok(el);
    const props = el.props as Record<string, unknown>;
    assert.equal(props['data-cf-beacon'], JSON.stringify({ token: 'token-123' }));
  });
});
