import { MetadataRoute } from 'next';
import { getAllArticles } from '@/lib/articles';
import { getAllBrands, getAllLures, getListedBrands } from '@/lib/data';
import { toLureListItems } from '@/lib/listData';
import { hasLurePageContent } from '@/lib/content';
import { getScenariosWithMinLures } from '@/lib/scenarios';
import { toValidDate } from '@/lib/sitemap';
import { SITE_URL } from '@/lib/utils';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const buildDate = new Date();
  const allLures = getAllLures();
  const listedBrands = getListedBrands();

  // 一覧ページ・トップページの lastModified は、配下のルアー・メーカーの最新更新日時にそろえる
  // （ビルドのたびに日時が変わると、中身が同じでも更新ありと伝えてしまうため）
  const latestTime = (values: (string | undefined)[]): number | undefined => {
    const times = values
      .map((v) => toValidDate(v)?.getTime())
      .filter((t): t is number => typeof t === 'number');
    return times.length > 0 ? Math.max(...times) : undefined;
  };
  const latestLureTime = latestTime(allLures.map((l) => l.lastUpdatedAt));
  const latestBrandTime = latestTime(listedBrands.map((b) => b.lastUpdatedAt));
  const latestOverallTime =
    latestLureTime !== undefined || latestBrandTime !== undefined
      ? Math.max(latestLureTime ?? 0, latestBrandTime ?? 0)
      : undefined;

  const rootLastMod = latestOverallTime !== undefined ? new Date(latestOverallTime) : buildDate;
  const luresListLastMod = latestLureTime !== undefined ? new Date(latestLureTime) : buildDate;
  const brandsListLastMod = latestBrandTime !== undefined ? new Date(latestBrandTime) : buildDate;

  // 本文ファイルがないルアーは sitemap から除外する（中身の薄いページ対策。本文ができたら自動で入る）
  const luresWithContent = allLures.filter((lure) => hasLurePageContent(lure.slug));

  const lures: MetadataRoute.Sitemap = luresWithContent.map((lure) => ({
    url: `${SITE_URL}/lures/${lure.slug}/`,
    lastModified: toValidDate(lure.lastUpdatedAt) ?? buildDate,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const brands: MetadataRoute.Sitemap = listedBrands.map((brand) => ({
    url: `${SITE_URL}/brands/${brand.slug}/`,
    lastModified: toValidDate(brand.lastUpdatedAt) ?? buildDate,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  // 該当が5件以上のシチュエーションページのみ sitemap に掲載する
  const allBrands = getAllBrands();
  const lureListItems = toLureListItems(allLures, allBrands);
  const availableScenarios = getScenariosWithMinLures(lureListItems, allBrands);
  const scenarios: MetadataRoute.Sitemap = availableScenarios.map((scenario) => ({
    url: `${SITE_URL}/scenarios/${scenario.id}/`,
    lastModified: luresListLastMod,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  // 公開記事（本番ビルドでは下書きを除く）。0件の間は一覧ページも載せない（noindex のため）
  const allArticles = getAllArticles();
  const articles: MetadataRoute.Sitemap = allArticles.length
    ? [
        { url: `${SITE_URL}/articles/`, lastModified: buildDate, changeFrequency: 'weekly', priority: 0.8 },
        ...allArticles.map((a) => ({
          url: `${SITE_URL}/articles/${a.slug}/`,
          lastModified: toValidDate(a.updatedAt || a.publishedAt) ?? buildDate,
          changeFrequency: 'monthly' as const,
          priority: 0.7,
        })),
      ]
    : [];

  return [
    {
      url: `${SITE_URL}/`,
      lastModified: rootLastMod,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/brands/`,
      lastModified: brandsListLastMod,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/lures/`,
      lastModified: luresListLastMod,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/spoons/weights/`,
      lastModified: luresListLastMod,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/glossary/`,
      lastModified: buildDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/about/`,
      lastModified: buildDate,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/privacy/`,
      lastModified: buildDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${SITE_URL}/contact/`,
      lastModified: buildDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    ...articles,
    ...lures,
    ...brands,
    ...scenarios,
  ];
}
