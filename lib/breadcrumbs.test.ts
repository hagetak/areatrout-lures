import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BreadcrumbItem,
  buildBreadcrumbJsonLd,
  toAbsoluteBreadcrumbUrl,
} from './breadcrumbs';
import { SITE_URL } from './utils';

test('toAbsoluteBreadcrumbUrl: 末尾スラッシュを補正し、絶対URLを返す', () => {
  const base = SITE_URL.replace(/\/+$/, '');

  // ルートパス
  assert.equal(toAbsoluteBreadcrumbUrl('/'), `${base}/`);
  assert.equal(toAbsoluteBreadcrumbUrl(''), `${base}/`);

  // 末尾スラッシュなしのパス
  assert.equal(toAbsoluteBreadcrumbUrl('/lures'), `${base}/lures/`);
  assert.equal(toAbsoluteBreadcrumbUrl('lures'), `${base}/lures/`);
  assert.equal(
    toAbsoluteBreadcrumbUrl('/lures/duo-spearhead-ryuki'),
    `${base}/lures/duo-spearhead-ryuki/`
  );

  // 末尾スラッシュありのパス
  assert.equal(toAbsoluteBreadcrumbUrl('/lures/'), `${base}/lures/`);
  assert.equal(
    toAbsoluteBreadcrumbUrl('/brands/smith/'),
    `${base}/brands/smith/`
  );

  // 完全な絶対URLが渡された場合
  assert.equal(
    toAbsoluteBreadcrumbUrl('https://example.com/test'),
    'https://example.com/test/'
  );
  assert.equal(
    toAbsoluteBreadcrumbUrl('https://example.com/test/'),
    'https://example.com/test/'
  );
});

test('buildBreadcrumbJsonLd: 先頭のホームを含まない items を渡すと自動でホームを付与し position が連番になる', () => {
  const items: BreadcrumbItem[] = [
    { label: 'ルアー一覧', href: '/lures/' },
    { label: 'スピアヘッド リュウキ', href: '/lures/duo-spearhead-ryuki/' },
  ];

  const jsonLd = buildBreadcrumbJsonLd(items);

  assert.equal(jsonLd['@context'], 'https://schema.org');
  assert.equal(jsonLd['@type'], 'BreadcrumbList');
  assert.equal(jsonLd.itemListElement.length, 3);

  // position 1: ホーム
  assert.deepEqual(jsonLd.itemListElement[0], {
    '@type': 'ListItem',
    position: 1,
    name: 'ホーム',
    item: `${SITE_URL}/`,
  });

  // position 2: ルアー一覧
  assert.deepEqual(jsonLd.itemListElement[1], {
    '@type': 'ListItem',
    position: 2,
    name: 'ルアー一覧',
    item: `${SITE_URL}/lures/`,
  });

  // position 3: スピアヘッド リュウキ
  assert.deepEqual(jsonLd.itemListElement[2], {
    '@type': 'ListItem',
    position: 3,
    name: 'スピアヘッド リュウキ',
    item: `${SITE_URL}/lures/duo-spearhead-ryuki/`,
  });
});

test('buildBreadcrumbJsonLd: 末尾スラッシュがない href も末尾スラッシュ付きの絶対URLになる', () => {
  const items: BreadcrumbItem[] = [
    { label: 'メーカー一覧', href: '/brands' },
    { label: 'DUO', href: '/brands/duo' },
  ];

  const jsonLd = buildBreadcrumbJsonLd(items);

  assert.equal(jsonLd.itemListElement.length, 3);
  assert.equal(jsonLd.itemListElement[1].item, `${SITE_URL}/brands/`);
  assert.equal(jsonLd.itemListElement[2].item, `${SITE_URL}/brands/duo/`);
});

test('buildBreadcrumbJsonLd: 先頭にすでにホームが含まれている場合は重複して追加しない', () => {
  const itemsWithHome: BreadcrumbItem[] = [
    { label: 'ホーム', href: '/' },
    { label: 'メーカー一覧', href: '/brands/' },
    { label: 'スミス', href: '/brands/smith/' },
  ];

  const jsonLd = buildBreadcrumbJsonLd(itemsWithHome);

  assert.equal(jsonLd.itemListElement.length, 3);
  assert.equal(jsonLd.itemListElement[0].position, 1);
  assert.equal(jsonLd.itemListElement[0].name, 'ホーム');
  assert.equal(jsonLd.itemListElement[0].item, `${SITE_URL}/`);
  assert.equal(jsonLd.itemListElement[1].position, 2);
  assert.equal(jsonLd.itemListElement[1].name, 'メーカー一覧');
  assert.equal(jsonLd.itemListElement[2].position, 3);
  assert.equal(jsonLd.itemListElement[2].name, 'スミス');
});

test('buildBreadcrumbJsonLd: 固定ページ（1件のみ渡された場合）でも position 1, 2 の連番になる', () => {
  const items: BreadcrumbItem[] = [{ label: 'このサイトについて', href: '/about/' }];

  const jsonLd = buildBreadcrumbJsonLd(items);

  assert.equal(jsonLd.itemListElement.length, 2);
  assert.deepEqual(jsonLd.itemListElement[0], {
    '@type': 'ListItem',
    position: 1,
    name: 'ホーム',
    item: `${SITE_URL}/`,
  });
  assert.deepEqual(jsonLd.itemListElement[1], {
    '@type': 'ListItem',
    position: 2,
    name: 'このサイトについて',
    item: `${SITE_URL}/about/`,
  });
});
