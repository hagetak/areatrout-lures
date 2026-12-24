import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getAllBrands, getAllLures } from '../lib/data';
import { collectAllPagesSeo, checkDuplicates, PageSeoInfo } from './check_seo_duplicates';

describe('scripts/check_seo_duplicates', () => {
  it('固定ページ・全メーカー・全ルアーの title / description を集める', async () => {
    const pages = await collectAllPagesSeo();
    assert.equal(pages.length, 8 + getAllBrands().length + getAllLures().length);
    assert.equal(new Set(pages.map((p) => p.path)).size, pages.length, '同じパスが二度集められている');
  });

  it('実データで全ページの title / description が重複なく設定されている', async () => {
    const report = checkDuplicates(await collectAllPagesSeo());
    assert.deepEqual([...report.duplicateTitles.keys()], [], '重複する title が存在しないこと');
    assert.deepEqual([...report.duplicateDescriptions.keys()], [], '重複する description が存在しないこと');
    assert.deepEqual(report.emptyMeta.map((p) => p.path), [], 'title または description が空のページが存在しないこと');
    assert.equal(report.ok, true);
  });

  it('重複する title を正しく検出できる', () => {
    const dummyPages: PageSeoInfo[] = [
      { path: '/page-1/', title: '同じタイトル', description: '説明1' },
      { path: '/page-2/', title: '同じタイトル', description: '説明2' },
      { path: '/page-3/', title: '別のタイトル', description: '説明3' },
    ];

    const report = checkDuplicates(dummyPages);
    assert.equal(report.ok, false);
    assert.equal(report.duplicateTitles.size, 1);
    assert.deepEqual(report.duplicateTitles.get('同じタイトル'), ['/page-1/', '/page-2/']);
  });

  it('重複する description を正しく検出できる', () => {
    const dummyPages: PageSeoInfo[] = [
      { path: '/page-1/', title: 'タイトル1', description: '同一の説明文' },
      { path: '/page-2/', title: 'タイトル2', description: '同一の説明文' },
    ];

    const report = checkDuplicates(dummyPages);
    assert.equal(report.ok, false);
    assert.equal(report.duplicateDescriptions.size, 1);
    assert.deepEqual(report.duplicateDescriptions.get('同一の説明文'), ['/page-1/', '/page-2/']);
  });

  it('空の title または description を検出できる', () => {
    const dummyPages: PageSeoInfo[] = [
      { path: '/page-1/', title: '', description: '説明1' },
      { path: '/page-2/', title: 'タイトル2', description: '   ' },
    ];

    const report = checkDuplicates(dummyPages);
    assert.equal(report.ok, false);
    assert.equal(report.emptyMeta.length, 2);
  });

  it('noindex のページは重複 title 検出の対象外となる', () => {
    const dummyPages: PageSeoInfo[] = [
      { path: '/brand-empty-1/', title: '未掲載メーカー', description: '説明A', noindex: true },
      { path: '/brand-empty-2/', title: '未掲載メーカー', description: '説明B', noindex: true },
      { path: '/page-1/', title: '通常ページ', description: '説明C' },
    ];

    const report = checkDuplicates(dummyPages);
    assert.equal(report.ok, true);
    assert.equal(report.duplicateTitles.size, 0);
  });
});
