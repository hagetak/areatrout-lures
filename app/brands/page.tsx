import React from 'react';
import type { Metadata } from 'next';
import { Container, Box, Grid } from '@mui/material';
import { getListedBrands } from '@/lib/data';
import { BrandCard } from '@/src/components/BrandCard';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { PageBanner } from '@/src/components/PageBanner';
import { JsonLd } from '@/src/components/JsonLd';
import { SITE_NAME } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';
import { generateBrandListJsonLd } from '@/lib/jsonld';

export function generateMetadata(): Metadata {
  const count = getListedBrands().length;
  return buildPageMetadata({
    title: `エリアトラウトルアーメーカー一覧（${count}社） | ${SITE_NAME}`,
    description: `フォレスト・ヴァルケイン・ノリーズをはじめとするエリアトラウト（管理釣り場）向けルアーメーカーの特徴・ラインナップ一覧です。`,
    path: '/brands/',
  });
}

export default function BrandsIndexPage() {
  const brands = getListedBrands();

  return (
    <Container maxWidth="lg">
      <JsonLd data={generateBrandListJsonLd(brands)} />
      <Breadcrumbs items={[{ label: 'メーカー一覧', href: '/brands/' }]} />
      <Box sx={{ my: 4 }}>
        <PageBanner
          eyebrow={`全 ${brands.length} メーカー収録`}
          title="エリアトラウトルアーメーカー一覧"
          description={`エリアトラウト用ルアーを展開する主要メーカーの特徴と登録モデル一覧です（全${brands.length}メーカー）。`}
          imageSrc="/art/site/banner-brands.webp"
        />

        <Grid container spacing={3}>
          {brands.map((brand) => (
            <Grid key={brand.id} size={{ xs: 12, sm: 6, md: 4 }}>
              <BrandCard brand={brand} />
            </Grid>
          ))}
        </Grid>
      </Box>
    </Container>
  );
}
