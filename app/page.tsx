// This is a Server Component
import React from 'react';
import type { Metadata } from 'next';
import { Box, Container, Typography } from '@mui/material';
import { getAllLures, getListedBrands } from '@/lib/data';
import { LureComparisonTool } from '@/src/components/LureComparisonTool';
import { toBrandListItem, toLureListItems } from '@/lib/listData';
import { HeroSection } from '@/src/components/HeroSection';
import { Lure, Brand } from '@/lib/types';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME, SITE_TAGLINE, generateWebSiteJsonLd } from '@/lib/utils';
import { JsonLd } from '@/src/components/JsonLd';

export const metadata: Metadata = buildPageMetadata({
  title: `${SITE_NAME}｜${SITE_TAGLINE}`,
  description:
    'エリアトラウト（管理釣り場）専用ルアーの比較図鑑。スプーン・クランク・ミノー・メタルバイブ・ボトムプラグを、自重(g)・全長(mm)・浮力(F/SS/S)・泳層・フック仕様・メーカーから横断比較できます。',
  path: '/',
});

export default function HomePage() {
  let allLures: Lure[] = [];
  let allBrands: Brand[] = [];
  let error: string | null = null;

  try {
    allLures = getAllLures();
    allBrands = getListedBrands();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
    console.error('Error loading data for HomePage:', error);
  }

  if (error) {
    return (
      <Container sx={{ py: { xs: 2, md: 4 } }}>
        <Typography color="error" variant="h5" sx={{ textAlign: 'center', mt: 4 }}>
          データの読み込み中にエラーが発生しました: {error}
        </Typography>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <JsonLd data={generateWebSiteJsonLd()} />
      <HeroSection />

      <Box id="comparison-tool" sx={{ mt: { xs: 3, md: 5 } }}>
        <LureComparisonTool lures={toLureListItems(allLures, allBrands)} brands={allBrands.map(toBrandListItem)} />
      </Box>
    </Container>
  );
}
