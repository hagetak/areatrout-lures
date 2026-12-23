import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_OG_IMAGE, buildPageMetadata, normalizePath } from './seo';

describe('normalizePath', () => {
  it('path の先頭と末尾にスラッシュを補完する', () => {
    assert.equal(normalizePath('lures/x'), '/lures/x/');
    assert.equal(normalizePath('/lures/x'), '/lures/x/');
    assert.equal(normalizePath('lures/x/'), '/lures/x/');
    assert.equal(normalizePath('/lures/x/'), '/lures/x/');
  });

  it('ルートパスはそのまま "/" を返す', () => {
    assert.equal(normalizePath('/'), '/');
    assert.equal(normalizePath(''), '/');
    assert.equal(normalizePath('   '), '/');
  });
});

describe('buildPageMetadata', () => {
  it('canonical と og:url が一致し正規化されたパスになる', () => {
    const meta = buildPageMetadata({
      title: 'テストタイトル',
      description: 'テスト説明文',
      path: 'lures/smith-d-contact',
    });

    assert.equal(meta.title, 'テストタイトル');
    assert.equal(meta.description, 'テスト説明文');
    assert.equal(meta.alternates?.canonical, '/lures/smith-d-contact/');
    assert.equal(meta.openGraph?.url, '/lures/smith-d-contact/');
    assert.equal(meta.alternates?.canonical, meta.openGraph?.url);
    assert.ok(meta.openGraph && 'type' in meta.openGraph);
    assert.equal(meta.openGraph.type, 'website');
    assert.ok(meta.twitter && 'card' in meta.twitter);
    assert.equal(meta.twitter.card, 'summary_large_image');
    assert.equal(meta.twitter.title, 'テストタイトル');
    assert.equal(meta.twitter?.description, 'テスト説明文');
  });

  it('image なしのときは openGraph.images と twitter.images に共通画像が入る', () => {
    const withoutImage = buildPageMetadata({
      title: 'テストタイトル',
      description: 'テスト説明文',
      path: '/about/',
    });
    assert.deepEqual(withoutImage.openGraph?.images, [DEFAULT_OG_IMAGE]);
    assert.deepEqual(withoutImage.twitter?.images, [DEFAULT_OG_IMAGE]);
    assert.deepEqual(withoutImage.openGraph?.images, ['/opengraph-image']);
  });

  it('image ありのときは openGraph.images と twitter.images の両方にその画像が入る', () => {
    const withImage = buildPageMetadata({
      title: 'テストタイトル',
      description: 'テスト説明文',
      path: '/lures/smith-d-contact/',
      image: '/images/lures/smith-d-contact.jpg',
    });
    assert.deepEqual(withImage.openGraph?.images, ['/images/lures/smith-d-contact.jpg']);
    assert.deepEqual(withImage.twitter?.images, ['/images/lures/smith-d-contact.jpg']);
  });

  it('noindex のとき robots に noindex, follow を設定する', () => {
    const base = { title: 't', description: 'd', path: '/brands/x/' };
    assert.equal(buildPageMetadata(base).robots, undefined);
    assert.deepEqual(buildPageMetadata({ ...base, noindex: true }).robots, { index: false, follow: true });
  });
});
