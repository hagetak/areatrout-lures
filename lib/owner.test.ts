import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getOwnerEntry, parseOwnerData, toOwnerBadges } from './owner';
import { toLureListItem } from './listData';
import { getAllLures } from './data';
import { OwnerBadges, OwnerComment } from '../src/components/OwnerBadges';

describe('lib/owner.ts', () => {
  test('正しい形のものだけを残す（true 以外・空のひとことは捨てる）', () => {
    const parsed = parseOwnerData({
      a: { owned: true, favorite: false, comment: '  よく使う  ' },
      b: { owned: 'yes', favorite: 1, comment: '' },
      c: 'broken',
      d: { favorite: true },
    });
    assert.deepEqual(parsed, {
      a: { owned: true, comment: 'よく使う' },
      d: { favorite: true },
    });
    assert.deepEqual(parseOwnerData([]), {});
    assert.deepEqual(parseOwnerData(null), {});
  });

  test('data/owner.json の中身どおりに一覧のバッジが付く（空ならどれにも付かない）', () => {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/owner.json'), 'utf8'));
    const entries = parseOwnerData(raw);
    for (const lure of getAllLures()) {
      assert.deepEqual(toLureListItem(lure, lure.brandId).owner, toOwnerBadges(entries[lure.slug]));
    }
  });

  test('1件入れるとバッジとひとことが出る', () => {
    const entry = getOwnerEntry('x', parseOwnerData({ x: { owned: true, favorite: true, comment: '朝一に投げる' } }));
    const badges = toOwnerBadges(entry);
    assert.deepEqual(badges, { owned: true, favorite: true });
    const html = renderToStaticMarkup(
      React.createElement(React.Fragment, null, [
        React.createElement(OwnerBadges, { key: 'b', owner: badges }),
        React.createElement(OwnerComment, { key: 'c', comment: entry?.comment }),
      ])
    );
    assert.ok(html.includes('管理人所持'));
    assert.ok(html.includes('管理人御用達'));
    assert.ok(html.includes('朝一に投げる'));
    assert.equal(renderToStaticMarkup(React.createElement(OwnerBadges, { owner: undefined })), '');
  });

  test('AI のバッチやスクリプトは data/owner.json に書き込まない', () => {
    const scriptsDir = path.join(process.cwd(), 'scripts');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(dir)) {
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) walk(full);
        else if (/\.(ts|js|mjs|cjs)$/.test(name) && !name.endsWith('.test.ts')) files.push(full);
      }
    };
    walk(scriptsDir);
    const offenders = files.filter((f) => fs.readFileSync(f, 'utf8').includes('owner.json'));
    assert.deepEqual(offenders, [], 'scripts/ の中に data/owner.json を扱うコードがある');
  });
});
