import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Box } from '@mui/material';
import { LurePageLayout } from '@/src/components/LurePageLayout';
import { LureArticle, References } from '@/src/components/PageArticle';
import { JsonLd } from '@/src/components/JsonLd';
import { getAllBrands, getAllLures, getBrandBySlug, getLureBySlug } from '@/lib/data';
import { getLurePageContent, hasLurePageContent } from '@/lib/content';
import { getArticlesForLure } from '@/lib/articles';
import { ArticleLinks } from '@/src/components/ArticleLinks';
import { getRelatedLures } from '@/lib/related';
import { buildFaqJsonLd, generateRelatedLuresItemListJsonLd } from '@/lib/jsonld';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME, generateLureJsonLd } from '@/lib/utils';

// 静的エクスポートのため、data/lures.json にあるルアーだけを生成する
export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  return getAllLures().map((lure) => ({ slug: lure.slug }));
}

function load(slug: string) {
  const lure = getLureBySlug(slug);
  const brand = lure ? getBrandBySlug(lure.brandId) : undefined;
  return lure && brand ? { lure, brand } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = load(slug);
  if (!data) return {};
  const { lure, brand } = data;
  const nameJaPart = lure.nameJa && lure.nameJa !== lure.name ? `（${lure.nameJa}）` : '';
  const variations = lure.variations.map((v) => v.name).filter(Boolean);
  const variationPart = variations.length > 1 ? `（${variations.join(' / ')}）` : '';
  const meta = buildPageMetadata({
    title: `${brand.name} ${lure.name}${nameJaPart} スペック・サイズ比較・使い分け | ${SITE_NAME}`,
    description: `${brand.name} ${lure.name}${nameJaPart}${variationPart}の自重(g)・全長(mm)・浮力タイプ・アクション特性と、エリアでの使いどころ・ウエイト選びを解説。`,
    path: `/lures/${slug}/`,
    image: lure.image,
    // 本文ファイルがないルアーはページを残すが、検索エンジンには登録させない（中身の薄いページ対策）
    noindex: !hasLurePageContent(lure.slug),
  });
  if (!lure.image) {
    if (meta.openGraph) delete meta.openGraph.images;
    if (meta.twitter) delete meta.twitter.images;
  }
  return meta;
}

export default async function LurePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = load(slug);
  if (!data) notFound();
  const { lure, brand } = data;
  const content = getLurePageContent(lure.slug);

  const allLures = getAllLures();
  const allBrands = getAllBrands();
  const brandMap = new Map(allBrands.map((b) => [b.id, b.name]));

  const related = getRelatedLures(lure, allLures);
  const relatedLures = related.map((rel) => ({
    lure: rel,
    brandName: brandMap.get(rel.brandId) || rel.brandId,
  }));

  // 同じメーカーの他ルアー（関連ルアーに出たものは除く）への内部リンク
  const relatedSlugs = new Set(related.map((r) => r.slug));
  const sameBrandLures = allLures
    .filter((l) => l.brandId === brand.id && l.slug !== lure.slug && !relatedSlugs.has(l.slug))
    .map((l) => ({ lure: l, brandName: brand.name }));

  const lureJsonLd = generateLureJsonLd(lure, brand, related);
  const relatedJsonLd = generateRelatedLuresItemListJsonLd(lure, related);
  const faqJsonLd = content ? buildFaqJsonLd(content.faqs) : null;

  return (
    <Box>
      {lureJsonLd && <JsonLd data={lureJsonLd} />}
      {relatedJsonLd && <JsonLd data={relatedJsonLd} />}
      {faqJsonLd && <JsonLd data={faqJsonLd} />}
      <LurePageLayout lure={lure} brand={brand} relatedLures={relatedLures} sameBrandLures={sameBrandLures}>
        {content && <LureArticle content={content} />}
        <ArticleLinks articles={getArticlesForLure(lure.slug)} />
        <References sources={lure.referenceSources} />
      </LurePageLayout>
    </Box>
  );
}
