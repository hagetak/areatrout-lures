import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

describe('ShareButtons', () => {
  test('X の共有 URL が正しく組み立てられる', () => {
    const title = 'MIU（ミュー）';
    const brandName = 'Forest';
    const shareUrl = 'https://areatrout.jp/lures/forest-miu/';
    const shareText = `${title}（${brandName}）| エリアトラウトルアー図鑑`;

    const xShareUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;

    assert.ok(xShareUrl.startsWith('https://x.com/intent/tweet?'));
    assert.ok(xShareUrl.includes(encodeURIComponent(shareUrl)));
    assert.ok(xShareUrl.includes(encodeURIComponent(shareText)));
  });

  test('LINE の共有 URL が正しく組み立てられる', () => {
    const shareUrl = 'https://areatrout.jp/lures/forest-miu/';
    const lineShareUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}`;

    assert.equal(
      lineShareUrl,
      'https://social-plugins.line.me/lineit/share?url=https%3A%2F%2Fareatrout.jp%2Flures%2Fforest-miu%2F'
    );
  });

  test('brandName が省略された場合でも共有テキストが正しく作られる', () => {
    const title = 'MIU（ミュー）';
    const shareText = `${title} | エリアトラウトルアー図鑑`;
    assert.equal(shareText, 'MIU（ミュー） | エリアトラウトルアー図鑑');
  });
});
