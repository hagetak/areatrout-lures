import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Box } from '@mui/material';
import { BrandPageLayout } from '@/src/components/BrandPageLayout';
import { BrandArticle, References } from '@/src/components/PageArticle';
import { JsonLd } from '@/src/components/JsonLd';
import { getAllBrands, getBrandBySlug, getBrandLureCount, getLuresByBrandId } from '@/lib/data';
import { getBrandPageContent } from '@/lib/content';
import { buildFaqJsonLd, generateBrandLuresItemListJsonLd } from '@/lib/jsonld';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME, generateBrandJsonLd } from '@/lib/utils';

// 静的エクスポートのため、data/brands.json にあるメーカーだけを生成する
export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  return getAllBrands().map((brand) => ({ slug: brand.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const brand = getBrandBySlug(slug);
  if (!brand) return {};
  return buildPageMetadata({
    title: `${brand.nameJa || brand.name} エリアトラウトルアー特集 | 特徴・評判・ルアー一覧 | ${SITE_NAME}`,
    description: brand.description,
    path: `/brands/${slug}/`,
    // ルアーが0件のメーカーはページを残す（あとで同じ URL を使う）が、検索エンジンには登録させない
    noindex: getBrandLureCount(brand.id) === 0,
  });
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const brand = getBrandBySlug(slug);
  if (!brand) notFound();
  const lures = getLuresByBrandId(brand.id);
  const content = getBrandPageContent(brand.slug);
  const faqJsonLd = content ? buildFaqJsonLd(content.faqs) : null;
  const brandLuresJsonLd = lures.length > 0 ? generateBrandLuresItemListJsonLd(brand, lures) : null;
  const displayName = brand.nameJa && brand.nameJa !== brand.name ? `${brand.name}（${brand.nameJa}）` : brand.name;

  return (
    <Box>
      <JsonLd data={generateBrandJsonLd(brand)} />
      {brandLuresJsonLd && <JsonLd data={brandLuresJsonLd} />}
      {faqJsonLd && <JsonLd data={faqJsonLd} />}
      <BrandPageLayout brand={brand} lures={lures}>
        {content && <BrandArticle brandName={displayName} content={content} />}
        <References sources={brand.referenceSources} />
      </BrandPageLayout>
    </Box>
  );
}
