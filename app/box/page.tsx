import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { Container, Box, CircularProgress, Typography } from '@mui/material';
import { getAllBrands, getAllLures } from '@/lib/data';
import { toBrandListItem, toLureListItems } from '@/lib/listData';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { PageBanner } from '@/src/components/PageBanner';
import { LureBoxView } from '@/src/components/LureBoxView';
import { SITE_NAME } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    title: `ルアーボックス編成・偏り分析・不足補完提案 | ${SITE_NAME}`,
    description:
      'お気に入りのエリアトラウトルアーをボックス編成し、浮力タイプやサイズの偏りを可視化。放流・渋い時間帯・ボトム攻略など状況に応じた「不足ピース」とおすすめルアーを理由付きで提案します。',
    path: '/box/',
  });
}

function LoadingFallback() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 8, gap: 2 }}>
      <CircularProgress size={28} />
      <Typography color="text.secondary">ルアーボックスを読み込み中...</Typography>
    </Box>
  );
}

export default function LureBoxPage() {
  const lures = getAllLures();
  const brands = getAllBrands();

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <Breadcrumbs items={[{ label: 'ルアーボックス', href: '/box/' }]} />

      <Box sx={{ my: 3 }}>
        <PageBanner
          eyebrow="マイボックス編成 ＆ 不足補完"
          title="ルアーボックス編成・偏り診断"
          description="お気に入りのエリアトラウトルアーをボックスに編成。スプーン・クランク・ボトムルアーの偏りを可視化し、放流直後やシブい時間帯など状況に応じた「不足ピース」を提案します。URL共有にも対応。"
          imageSrc="/art/site/banner-lures.webp"
        />

        <Suspense fallback={<LoadingFallback />}>
          <LureBoxView
            allLures={toLureListItems(lures, brands)}
            allBrands={brands.map(toBrandListItem)}
          />
        </Suspense>
      </Box>
    </Container>
  );
}
