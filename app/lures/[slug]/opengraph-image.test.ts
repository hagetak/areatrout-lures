import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import Image, { generateStaticParams, size, contentType } from './opengraph-image';
import { getAllLures } from '@/lib/data';

describe('app/lures/[slug]/opengraph-image.tsx', () => {
  test('size と contentType が正しく設定されている', () => {
    assert.deepEqual(size, { width: 1200, height: 630 });
    assert.equal(contentType, 'image/png');
  });

  test('generateStaticParams が全ルアーのスラッグを返す', () => {
    const params = generateStaticParams();
    const allLures = getAllLures();
    assert.equal(params.length, allLures.length);
    assert.deepEqual(
      params.map((p) => p.slug),
      allLures.map((l) => l.slug)
    );
  });

  test('実在するルアーのスラグで ImageResponse が生成できる', async () => {
    const response = await Image({ params: Promise.resolve({ slug: 'forest-miu' }) });
    assert.ok(response);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
  });

  test('存在しないスラグでも安全にフォールバック画像が生成できる', async () => {
    const response = await Image({ params: Promise.resolve({ slug: 'non-existent-lure' }) });
    assert.ok(response);
    assert.equal(response.status, 200);
  });
});
