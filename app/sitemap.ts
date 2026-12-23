import { MetadataRoute } from 'next';
import { getAllLures, getListedBrands } from '@/lib/data';
import { toValidDate } from '@/lib/sitemap';
import { SITE_URL } from '@/lib/utils';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const buildDate = new Date();

  const lures: MetadataRoute.Sitemap = getAllLures()
    .map((lure) => ({
      url: `${SITE_URL}/lures/${lure.slug}/`,
      lastModified: toValidDate(lure.lastUpdatedAt) ?? buildDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

  const brands: MetadataRoute.Sitemap = getListedBrands()
    .map((brand) => ({
      url: `${SITE_URL}/brands/${brand.slug}/`,
      lastModified: toValidDate(brand.lastUpdatedAt) ?? buildDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));

  return [
    {
      url: `${SITE_URL}/`,
      lastModified: buildDate,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/brands/`,
      lastModified: buildDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/lures/`,
      lastModified: buildDate,
      changeFrequency: 'weekly',
      priority: 0.9,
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
    ...lures,
    ...brands,
  ];
}
