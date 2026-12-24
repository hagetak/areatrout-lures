import React from 'react';
import type { Metadata } from 'next';
import { Container, Box, Typography, Paper, Divider } from '@mui/material';
import { getAllBrands, getAllLures, getListedBrands } from '@/lib/data';
import { LureList } from '@/src/components/LureList';
import { toBrandListItem, toLureListItems } from '@/lib/listData';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { AppLink } from '@/src/components/AppLink';
import { PageBanner } from '@/src/components/PageBanner';
import { JsonLd } from '@/src/components/JsonLd';
import { SITE_NAME } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';
import { generateLureListJsonLd } from '@/lib/jsonld';

export function generateMetadata(): Metadata {
  const count = getAllLures().length;
  return buildPageMetadata({
    title: `エリアトラウトルアー一覧（${count}シリーズ） | ${SITE_NAME}`,
    description: `管理釣り場（エリアトラウト）向けスプーン・クランク・ミノー・バイブレーションの登録一覧ページです。`,
    path: '/lures/',
  });
}

export default function LuresIndexPage() {
  const lures = getAllLures();
  const brands = getAllBrands();
  const listedBrands = getListedBrands();
  const luresByBrand = new Map<string, typeof lures>();
  for (const lure of lures) {
    const list = luresByBrand.get(lure.brandId) ?? [];
    list.push(lure);
    luresByBrand.set(lure.brandId, list);
  }

  return (
    <Container maxWidth="lg">
      <JsonLd data={generateLureListJsonLd(lures)} />
      <Breadcrumbs items={[{ label: 'ルアー一覧', href: '/lures/' }]} />
      <Box sx={{ my: 4 }}>
        <PageBanner
          eyebrow={`全 ${lures.length} シリーズ収録`}
          title="エリアトラウトルアー一覧"
          description={`登録されているエリアトラウトルアーの全モデル一覧です（全${lures.length}シリーズ）。自重・全長・浮力・泳層による詳細絞り込みはトップページの比較ツールから行えます。`}
          imageSrc="/art/site/banner-lures.webp"
        />

        <LureList lures={toLureListItems(lures, brands)} brands={brands.map(toBrandListItem)} />

        {/* クローラ・ユーザー双方が全モデルへ1クリックで到達できるメーカー別全件索引 */}
        <Box component="section" sx={{ mt: 6 }} aria-labelledby="all-lures-index-heading">
          <Divider sx={{ mb: 4 }} />
          <Typography id="all-lures-index-heading" variant="h5" component="h2" gutterBottom sx={{ fontWeight: 700 }}>
            メーカー別・全エリアルアー索引（全{lures.length}シリーズ）
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            登録されているすべてのメーカー・エリアルアーページへの直接リンク一覧です。
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
              gap: 2,
            }}
          >
            {listedBrands.map((brand) => {
              const brandLures = luresByBrand.get(brand.id) ?? [];
              if (brandLures.length === 0) return null;
              return (
                <Paper key={brand.id} variant="outlined" sx={{ p: 2 }}>
                  <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, mb: 1 }}>
                    <AppLink href={`/brands/${brand.slug}/`} underline="hover">
                      {brand.name}
                      {brand.nameJa && brand.nameJa !== brand.name ? `（${brand.nameJa}）` : ''}
                    </AppLink>
                  </Typography>
                  <Box component="ul" sx={{ m: 0, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                    {brandLures.map((lure) => (
                      <Box component="li" key={lure.id} sx={{ fontSize: '0.875rem' }}>
                        <AppLink href={`/lures/${lure.slug}/`} underline="hover" color="text.primary">
                          {lure.nameJa || lure.name}
                        </AppLink>
                      </Box>
                    ))}
                  </Box>
                </Paper>
              );
            })}
          </Box>
        </Box>
      </Box>
    </Container>
  );
}
