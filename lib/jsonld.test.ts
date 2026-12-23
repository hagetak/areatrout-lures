import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFaqJsonLd, serializeJsonLd } from './jsonld';

test('serializeJsonLd は script 要素を抜けられる文字をエスケープする', () => {
  const out = serializeJsonLd({ name: '</script><script>alert(1)</script>& ' });
  assert.ok(!out.includes('<'));
  assert.ok(!out.includes('>'));
  assert.ok(!out.includes('&'));
  assert.ok(!out.includes(' '));
  assert.deepEqual(JSON.parse(out), { name: '</script><script>alert(1)</script>& ' });
});

test('buildFaqJsonLd は FAQ が無ければ null', () => {
  assert.equal(buildFaqJsonLd([]), null);
  const ld = buildFaqJsonLd([{ question: 'Q', answer: 'A' }]);
  assert.equal(ld?.['@type'], 'FAQPage');
});
