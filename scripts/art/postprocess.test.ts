import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { catalog } from './catalog';
import { buildBrandedSnsTargets, buildIco, deriveBrandIcons, SNS_TEXT } from './postprocess';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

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

describe('scripts/art SNS 素材', () => {
  it('カタログに SNS 素材と Instagram ハイライトカバーがある', () => {
    const items = catalog();
    const sns = items.filter((a) => a.kind === 'sns').map((a) => a.key);
    const highlight = items.filter((a) => a.kind === 'highlight').map((a) => a.key);
    for (const key of ['x-header-clean', 'yt-banner-clean', 'yt-thumb-bg', 'ig-feed-bg', 'short-vertical-bg']) {
      assert.ok(sns.includes(key), `SNS 素材が不足: ${key}`);
    }
    assert.equal(highlight.length, 4);
    for (const a of items.filter((x) => x.kind === 'sns' || x.kind === 'highlight')) {
      assert.ok(a.out.startsWith('assets/sns/'), `${a.key} の出力先`);
    }
  });

  it('マスターアイコンから各 SNS のプロフィール画像を作り、文字入り版の HTML にサイト名とドメインが入る', async () => {
    const root = mkdtempSync(join(tmpdir(), 'art-sns-'));
    try {
      const master = await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 29, g: 78, b: 137, alpha: 1 } } })
        .png()
        .toBuffer();
      const files = await deriveBrandIcons(master, root);
      for (const rel of [
        'assets/sns/x/x-avatar.png',
        'assets/sns/youtube/yt-avatar.png',
        'assets/sns/youtube/yt-watermark.png',
        'assets/sns/instagram/ig-avatar.png',
        'assets/sns/tiktok/tiktok-avatar.png',
      ]) {
        assert.ok(files.includes(rel), `${rel} が作られていない`);
        assert.ok(existsSync(join(root, rel)));
      }
      assert.equal((await sharp(join(root, 'assets/sns/x/x-avatar.png')).metadata()).width, 400);

      assert.deepEqual(buildBrandedSnsTargets(root), [], 'クリーン版の背景が無ければ何も作らない');
      for (const rel of ['assets/sns/x/x-header-clean.png', 'assets/sns/youtube/yt-banner-clean.png', 'assets/sns/youtube/yt-shorts-cover-bg.png']) {
        mkdirSync(dirname(join(root, rel)), { recursive: true });
        writeFileSync(join(root, rel), master);
      }
      const targets = buildBrandedSnsTargets(root);
      assert.deepEqual(
        targets.map((t) => t.rel),
        ['assets/sns/x/x-header.png', 'assets/sns/youtube/yt-banner.png', 'assets/sns/tiktok/tiktok-endcard-9x16.png']
      );
      for (const t of targets) {
        assert.ok(t.html.includes(SNS_TEXT.siteName), `${t.rel} にサイト名が無い`);
        assert.ok(t.html.includes(SNS_TEXT.domain), `${t.rel} にドメインが無い`);
        assert.ok(!t.html.includes('渓流'), `${t.rel} に渓流の文言が残っている`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
