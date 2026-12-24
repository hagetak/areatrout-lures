import type { Metadata } from 'next';
import { getAllBrands, getAllLures } from '../lib/data';
import { metadata as homeMetadata } from '../app/page';
import { metadata as aboutMetadata } from '../app/about/page';
import { metadata as privacyMetadata } from '../app/privacy/page';
import { metadata as contactMetadata } from '../app/contact/page';
import { generateMetadata as boxMetadata } from '../app/box/page';
import { generateMetadata as diagnosisMetadata } from '../app/diagnosis/page';
import { generateMetadata as luresIndexMetadata } from '../app/lures/page';
import { generateMetadata as brandsIndexMetadata } from '../app/brands/page';
import { generateMetadata as lureMetadata } from '../app/lures/[slug]/page';
import { generateMetadata as brandMetadata } from '../app/brands/[slug]/page';

export interface PageSeoInfo {
  path: string;
  title: string;
  description: string;
  noindex?: boolean;
}

export interface DuplicateReport {
  ok: boolean;
  totalPages: number;
  indexablePages: number;
  duplicateTitles: Map<string, string[]>;
  duplicateDescriptions: Map<string, string[]>;
  emptyMeta: PageSeoInfo[];
}

const toPageSeo = (path: string, meta: Metadata): PageSeoInfo => {
  const robots = meta.robots;
  const noindex = typeof robots === 'object' && robots !== null && robots.index === false;
  return {
    path,
    title: typeof meta.title === 'string' ? meta.title : '',
    description: meta.description ?? '',
    ...(noindex ? { noindex: true } : {}),
  };
};

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

/**
 * サイト内の全ページ（固定ページ・全メーカー・全ルアー）の SEO メタ情報を集める。
 * title / description は各ページの metadata・generateMetadata から取るので、ページ側と食い違わない。
 */
export async function collectAllPagesSeo(): Promise<PageSeoInfo[]> {
  const pages: PageSeoInfo[] = [
    toPageSeo('/', homeMetadata),
    toPageSeo('/lures/', luresIndexMetadata()),
    toPageSeo('/brands/', brandsIndexMetadata()),
    toPageSeo('/diagnosis/', diagnosisMetadata()),
    toPageSeo('/box/', boxMetadata()),
    toPageSeo('/about/', aboutMetadata),
    toPageSeo('/privacy/', privacyMetadata),
    toPageSeo('/contact/', contactMetadata),
  ];

  for (const brand of getAllBrands()) {
    pages.push(toPageSeo(`/brands/${brand.slug}/`, await brandMetadata(params(brand.slug))));
  }

  for (const lure of getAllLures()) {
    pages.push(toPageSeo(`/lures/${lure.slug}/`, await lureMetadata(params(lure.slug))));
  }

  return pages;
}

/**
 * 渡されたページのリストから title および description の重複・欠損を検出する。
 */
export function checkDuplicates(pages: PageSeoInfo[]): DuplicateReport {
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();
  const emptyMeta: PageSeoInfo[] = [];

  for (const page of pages) {
    const trimmedTitle = (page.title || '').trim();
    const trimmedDesc = (page.description || '').trim();

    if (!trimmedTitle || !trimmedDesc) {
      emptyMeta.push(page);
    }

    // noindex のページ（ルアー0件のメーカー等）は重複の対象外とするが、空チェックは行う
    if (page.noindex) {
      continue;
    }

    const titlePaths = titleMap.get(trimmedTitle) || [];
    titlePaths.push(page.path);
    titleMap.set(trimmedTitle, titlePaths);

    const descPaths = descMap.get(trimmedDesc) || [];
    descPaths.push(page.path);
    descMap.set(trimmedDesc, descPaths);
  }

  const pickDuplicates = (map: Map<string, string[]>) =>
    new Map([...map.entries()].filter(([, paths]) => paths.length > 1));
  const duplicateTitles = pickDuplicates(titleMap);
  const duplicateDescriptions = pickDuplicates(descMap);

  return {
    ok: duplicateTitles.size === 0 && duplicateDescriptions.size === 0 && emptyMeta.length === 0,
    totalPages: pages.length,
    indexablePages: pages.filter((p) => !p.noindex).length,
    duplicateTitles,
    duplicateDescriptions,
    emptyMeta,
  };
}

/**
 * CLI 実行エントリーポイント
 */
export async function runSeoDuplicateCheck(): Promise<boolean> {
  console.log('--- SEO Title & Description 重複検出開始 ---');
  const report = checkDuplicates(await collectAllPagesSeo());

  console.log(`総ページ数: ${report.totalPages}（インデックス対象: ${report.indexablePages}）`);

  if (report.emptyMeta.length > 0) {
    console.error(`\n[ERROR] title または description が空のページが ${report.emptyMeta.length} 件あります:`);
    for (const p of report.emptyMeta) {
      console.error(`  - ${p.path} (title="${p.title}", desc="${p.description}")`);
    }
  }

  if (report.duplicateTitles.size > 0) {
    console.error(`\n[ERROR] 重複する title が ${report.duplicateTitles.size} 件検出されました:`);
    for (const [title, paths] of report.duplicateTitles.entries()) {
      console.error(`  - タイトル: "${title}"`);
      for (const p of paths) console.error(`      URL: ${p}`);
    }
  }

  if (report.duplicateDescriptions.size > 0) {
    console.error(`\n[ERROR] 重複する description が ${report.duplicateDescriptions.size} 件検出されました:`);
    for (const [desc, paths] of report.duplicateDescriptions.entries()) {
      console.error(`  - 説明文: "${desc}"`);
      for (const p of paths) console.error(`      URL: ${p}`);
    }
  }

  if (report.ok) {
    console.log('[SUCCESS] すべての title / description が一意であり、重複・空欄はありません。');
  }
  return report.ok;
}

// 直接実行された場合はチェックを実行し、成否に応じて終了コードを返す
if (process.argv[1]?.endsWith('check_seo_duplicates.ts')) {
  runSeoDuplicateCheck().then((success) => process.exit(success ? 0 : 1));
}
