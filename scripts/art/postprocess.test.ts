import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { catalog } from './catalog';
import { buildIco } from './postprocess';

describe('scripts/art/catalog', () => {
  it('キーと出力パスがすべて一意で、暖色・紙/布テクスチャ回避の指示が含まれる', () => {
    const items = catalog();
    assert.ok(items.length >= 6);

    const keys = new Set<string>();
    const outs = new Set<string>();
    for (const item of items) {
      assert.ok(!keys.has(item.key), `重複キー: ${item.key}`);
      assert.ok(!outs.has(item.out), `重複出力パス: ${item.out}`);
      keys.add(item.key);
      outs.add(item.out);

      assert.ok(item.w > 0 && item.h > 0);
      assert.match(item.prompt, /cool-neutral/i, `${item.key} にクール〜ニュートラル指定が必要`);
      assert.match(item.prompt, /no paper/i, `${item.key} に紙質感回避が必要`);
      assert.match(item.prompt, /no text/i, `${item.key} に文字なし指定が必要`);
    }
  });
});

describe('scripts/art/postprocess buildIco', () => {
  it('16/32/48px の PNG フレームから正しい ICO ヘッダとディレクトリ構造を生成する', async () => {
    const sizes = [16, 32, 48];
    const frames = await Promise.all(
      sizes.map(async (size) => ({
        size,
        data: await sharp({
          create: { width: size, height: size, channels: 4, background: { r: 29, g: 78, b: 137, alpha: 1 } },
        })
          .png()
          .toBuffer(),
      }))
    );

    const ico = buildIco(frames);
    assert.equal(ico.readUInt16LE(0), 0); // reserved
    assert.equal(ico.readUInt16LE(2), 1); // type ICO
    assert.equal(ico.readUInt16LE(4), 3); // 3 frames

    let expectedOffset = 6 + 16 * 3;
    for (let i = 0; i < frames.length; i++) {
      const base = 6 + i * 16;
      assert.equal(ico.readUInt8(base), sizes[i]);
      assert.equal(ico.readUInt8(base + 1), sizes[i]);
      assert.equal(ico.readUInt32LE(base + 8), frames[i].data.length);
      assert.equal(ico.readUInt32LE(base + 12), expectedOffset);
      // PNG signature at offset
      assert.deepEqual(ico.subarray(expectedOffset, expectedOffset + 4), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      expectedOffset += frames[i].data.length;
    }
    assert.equal(ico.length, expectedOffset);
  });

  it('空配列はエラーになる', () => {
    assert.throws(() => buildIco([]), /最低 1 枚/);
  });
});
