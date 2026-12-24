import { getAllBrands, getAllLures } from '@/lib/data';
import { getRecentLures, buildLureRssFeed } from '@/lib/recentLures';

export const dynamic = 'force-static';

export async function GET(): Promise<Response> {
  const lures = getAllLures();
  const brands = getAllBrands();
  const recent = getRecentLures(lures, 20);
  const brandMap = new Map(brands.map((b) => [b.id, b.nameJa || b.name]));
  const xml = buildLureRssFeed(recent, brandMap);

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
