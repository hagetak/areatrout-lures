import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { optimizeImage } from './image_utils';

async function createSolidPng(width: number, height: number, alpha = 1): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 30, g: 120, b: 180, alpha },
    },
  })
    .png()
    .toBuffer();
}

describe('optimizeImage', () => {
  test('大きなルアー画像は長辺 1200px 以内に縮小し、JPEG 出力時は透過を白背景でフラット化する', async () => {
    const input = await createSolidPng(1600, 800, 0.5);
    const out = await optimizeImage(input, 'lure', 'public/images/lures/sample.jpg');
    const meta = await sharp(out).metadata();

    assert.equal(meta.format, 'jpeg');
    assert.equal(meta.width, 1200);
    assert.equal(meta.height, 600);
    assert.equal(meta.hasAlpha, false);
  });

  test('大きなメーカーロゴは長辺 800px 以内に縮小し、PNG 出力時は透過を保持する', async () => {
    const input = await createSolidPng(1000, 500, 0.4);
    const out = await optimizeImage(input, 'brand', 'public/images/brands/sample.png');
    const meta = await sharp(out).metadata();

    assert.equal(meta.format, 'png');
    assert.equal(meta.width, 800);
    assert.equal(meta.height, 400);
    assert.equal(meta.hasAlpha, true);
  });

  test('上限より小さい画像は拡大しない', async () => {
    const input = await createSolidPng(320, 180, 1);
    const out = await optimizeImage(input, 'brand', 'public/images/brands/small.png');
    const meta = await sharp(out).metadata();

    assert.equal(meta.width, 320);
    assert.equal(meta.height, 180);
  });
});
