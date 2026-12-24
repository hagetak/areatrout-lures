import React from 'react';
import type { Metadata } from 'next';
import {
  Container,
  Box,
  Typography,
  Grid,
  Button,
} from '@mui/material';
import NewReleasesRoundedIcon from '@mui/icons-material/NewReleasesRounded';
import RssFeedIcon from '@mui/icons-material/RssFeed';
import { getAllBrands } from '@/lib/data';
import { toLureListItem } from '@/lib/listData';
import { getRecentLures } from '@/lib/recentLures';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { JsonLd } from '@/src/components/JsonLd';
import { LureCard } from '@/src/components/LureCard';
import { buildItemListJsonLd } from '@/lib/jsonld';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/utils';

export const dynamic = 'force-static';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: `新着・更新ルアー一覧（直近30件） | ${SITE_NAME}`,
    description:
      'エリアトラウトルアー図鑑に新しく登録されたルアーや、スペック・カラー等の情報が更新されたルアーの最新30件一覧です。',
    path: '/lures/new/',
  });
}

export default function NewLuresPage() {
  const recentLures = getRecentLures(30);
  const brands = getAllBrands();
  const brandMap = new Map(brands.map((b) => [b.id, b.nameJa || b.name]));

  const breadcrumbItems = [
    { label: 'ルアー一覧', href: '/lures/' },
    { label: '新着・更新ルアー', href: '/lures/new/' },
  ];

  const itemListJsonLd = buildItemListJsonLd({
    name: `新着・更新ルアー一覧 | ${SITE_NAME}`,
    description: 'エリアトラウトルアー図鑑の最新追加・更新ルアー一覧です。',
    url: `${SITE_URL}/lures/new/`,
    itemListElement: recentLures.map((lure) => {
      const brandName = brandMap.get(lure.brandId) || lure.brandId;
      return {
        name: `${brandName} ${lure.nameJa || lure.name}`,
        url: `${SITE_URL}/lures/${lure.slug}/`,
        image: lure.image ? `${SITE_URL}${lure.image}` : undefined,
      };
    }),
  });

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {itemListJsonLd && <JsonLd data={itemListJsonLd} />}
      <Breadcrumbs items={breadcrumbItems} />

      {/* ページヘッダー */}
      <Box component="header" sx={{ my: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <NewReleasesRoundedIcon color="primary" sx={{ fontSize: '2.2rem' }} />
          <Typography variant="h2" component="h1">
            新着・更新ルアー
          </Typography>
        </Box>
        <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 880, mb: 2 }}>
          エリアトラウトルアー図鑑に新しく登録されたルアーや、スペック・カラー等のデータが更新されたルアーの直近30件です。最新のルアー展開や追加情報のチェックにご活用ください。
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Button
            component="a"
            href="/feed.xml"
            target="_blank"
            rel="noopener noreferrer"
            variant="outlined"
            size="small"
            startIcon={<RssFeedIcon />}
            sx={{ textTransform: 'none' }}
          >
            RSSフィード（更新通知）
          </Button>
        </Box>
      </Box>

      {/* ルアー一覧グリッド */}
      {recentLures.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>
          現在、表示できるルアーがありません。
        </Typography>
      ) : (
        <Grid container spacing={3}>
          {recentLures.map((lure) => {
            const brandName = brandMap.get(lure.brandId) || lure.brandId;
            return (
              <Grid key={lure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                <LureCard
                  lure={toLureListItem(lure, brandName)}
                  brandName={brandName}
                  layout="stacked"
                />
              </Grid>
            );
          })}
        </Grid>
      )}
    </Container>
  );
}
