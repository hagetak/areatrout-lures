import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toEmbeddableFormUrl } from './contact';

const BASE = 'https://docs.google.com/forms/d/e/abc123/viewform';

test('共有リンクの usp を除去し embedded=true を付与する', () => {
  assert.deepEqual(toEmbeddableFormUrl(`${BASE}?usp=publish-editor`), {
    openUrl: BASE,
    embedUrl: `${BASE}?embedded=true`,
  });
});

test('embedded=true が既にあっても二重にしない', () => {
  assert.equal(toEmbeddableFormUrl(`${BASE}?embedded=true`)?.embedUrl, `${BASE}?embedded=true`);
});

test('空・不正・Google フォーム以外の URL は null', () => {
  assert.equal(toEmbeddableFormUrl(''), null);
  assert.equal(toEmbeddableFormUrl(undefined), null);
  assert.equal(toEmbeddableFormUrl('not a url'), null);
  assert.equal(toEmbeddableFormUrl('http://docs.google.com/forms/d/e/abc/viewform'), null);
  assert.equal(toEmbeddableFormUrl('https://evil.example.com/forms/x'), null);
  assert.equal(toEmbeddableFormUrl('https://docs.google.com/document/d/x'), null);
  assert.equal(toEmbeddableFormUrl('javascript:alert(1)'), null);
});
