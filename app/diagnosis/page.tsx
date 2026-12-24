import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { Container, Box, CircularProgress, Typography } from '@mui/material';
import { getAllBrands, getAllLures } from '@/lib/data';
import { toBrandListItem, toLureListItems } from '@/lib/listData';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { PageBanner } from '@/src/components/PageBanner';
import { DiagnosisWizard } from '@/src/components/DiagnosisWizard';
import { SITE_NAME } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: `釣行条件診断「今日の1本」 | ${SITE_NAME}`,
    description:
      '季節・活性・水深・スタイルの4問に答えるだけで、今日の釣行に最適なエリアトラウトルアー3本を提案。ルアー選びに迷うアングラーのための釣行条件診断ツールです。',
    path: '/diagnosis/',
  });
}

function LoadingFallback() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8, gap: 2 }}>
      <CircularProgress size={28} />
      <Typography color="text.secondary">診断ツールを読み込み中...</Typography>
    </Box>
  );
}

export default function DiagnosisPage() {
  const lures = getAllLures();
  const brands = getAllBrands();

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Breadcrumbs items={[{ label: '釣行条件診断', href: '/diagnosis/' }]} />

      <Box sx={{ my: 3 }}>
        <PageBanner
          eyebrow="4問で決まる今日のルアー選び"
          title="釣行条件診断「今日の1本」"
          description="どのルアーを投げればいいか迷ったときに。季節や魚の活性、狙いたい水深に合わせた最適なルアーを、登録全モデルの中から理由付きで提案します。"
          imageSrc="/art/site/hero-area.webp"
        />

        <Suspense fallback={<LoadingFallback />}>
          <DiagnosisWizard
            lures={toLureListItems(lures, brands)}
            brands={brands.map(toBrandListItem)}
          />
        </Suspense>
      </Box>
    </Container>
  );
}
