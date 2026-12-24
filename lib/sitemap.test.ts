import fs from 'node:fs';
import path from 'node:path';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { toValidDate } from './sitemap';
import sitemap from '../app/sitemap';
import { generateMetadata as lureGenerateMetadata } from '../app/lures/[slug]/page';
import { getAllLures } from './data';
import { SITE_URL } from './utils';

describe('toValidDate', () => {
  test('returns Date object for valid ISO 8601 strings', () => {
    const isoString = '2026-12-08T00:00:00.000Z';
    const result = toValidDate(isoString);
    assert.ok(result instanceof Date);
    assert.equal(result.toISOString(), isoString);

    const dateOnly = '2026-03-15';
    const resultDateOnly = toValidDate(dateOnly);
    assert.ok(resultDateOnly instanceof Date);
    assert.ok(!Number.isNaN(resultDateOnly.getTime()));
  });

  test('returns undefined for undefined, null, or empty string', () => {
    assert.equal(toValidDate(undefined), undefined);
    assert.equal(toValidDate(null as unknown as undefined), undefined);
    assert.equal(toValidDate(''), undefined);
    assert.equal(toValidDate('   '), undefined);
  });

  test('returns undefined for non-string values', () => {
    assert.equal(toValidDate(123 as unknown as string), undefined);
    assert.equal(toValidDate({} as unknown as string), undefined);
  });

  test('returns undefined for invalid date strings', () => {
    assert.equal(toValidDate('invalid-date-string'), undefined);
    assert.equal(toValidDate('not-a-date'), undefined);
    assert.equal(toValidDate('2026-99-99'), undefined);
  });
});

describe('sitemap & metadata lure content filter', () => {
  const sampleLure = getAllLures()[0];
  const sampleSlug = sampleLure.slug;
  const contentFilePath = path.join(process.cwd(), 'data', 'content', 'lures', `${sampleSlug}.json`);

  test('本文がないルアーは詳細ページが noindex, follow になり、sitemap に入らない', async () => {
    // 事前条件: 本文ファイルが存在しないことを確認
    assert.ok(!fs.existsSync(contentFilePath), `本文ファイルが既に存在します: ${contentFilePath}`);

    // metadata の検証
    const meta = await lureGenerateMetadata({ params: Promise.resolve({ slug: sampleSlug }) });
    assert.deepEqual(meta.robots, { index: false, follow: true });

    // sitemap の検証
    const entries = sitemap();
    const urls = entries.map((e) => e.url);
    assert.ok(!urls.includes(`${SITE_URL}/lures/${sampleSlug}/`), '本文なしルアーが sitemap に含まれている');
  });

  test('本文ができると自動で noindex が外れ、sitemap に入る', async () => {
    try {
      // 一時的に本文ファイルを作成
      fs.writeFileSync(
        contentFilePath,
        JSON.stringify({
          catchHeadline: 'テストキャッチコピー',
          overviewParagraph: 'テスト概要文',
        }),
        'utf8'
      );

      // metadata の検証: noindex が外れている（robots が undefined または index: true）
      const meta = await lureGenerateMetadata({ params: Promise.resolve({ slug: sampleSlug }) });
      const robots = meta.robots;
      const isNoindex = typeof robots === 'object' && robots !== null && robots.index === false;
      assert.ok(!isNoindex, '本文があるルアーに noindex が設定されている');

      // sitemap の検証: sitemap に含まれる
      const entries = sitemap();
      const urls = entries.map((e) => e.url);
      assert.ok(urls.includes(`${SITE_URL}/lures/${sampleSlug}/`), '本文ありルアーが sitemap に含まれていない');
    } finally {
      // クリーンアップ
      if (fs.existsSync(contentFilePath)) {
        fs.unlinkSync(contentFilePath);
      }
    }

    // 削除後は再度 noindex になり、sitemap から外れる
    const restoredMeta = await lureGenerateMetadata({ params: Promise.resolve({ slug: sampleSlug }) });
    assert.deepEqual(restoredMeta.robots, { index: false, follow: true });

    const restoredEntries = sitemap();
    const restoredUrls = restoredEntries.map((e) => e.url);
    assert.ok(!restoredUrls.includes(`${SITE_URL}/lures/${sampleSlug}/`), '削除後に sitemap に残っている');
  });
});
