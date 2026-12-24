import type { Metadata } from 'next';
import {
  Container,
  Box,
  Typography,
  Grid,
  Button,
  Chip,
  Divider,
} from '@mui/material';
import ScaleIcon from '@mui/icons-material/Scale';
import LayersIcon from '@mui/icons-material/Layers';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { JsonLd } from '@/src/components/JsonLd';
import { LureCard } from '@/src/components/LureCard';
import { SpoonWeightChart } from '@/src/components/SpoonWeightChart';
import { getAllBrands, getAllLures } from '@/lib/data';
import { toLureListItem } from '@/lib/listData';
import {
  buildSpoonWeightChartData,
  groupSpoonsByWeightRange,
  SPOON_WEIGHT_RANGES,
} from '@/lib/spoonWeights';
import { buildItemListJsonLd } from '@/lib/jsonld';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/utils';

export const dynamic = 'force-static';

export async function generateMetadata(): Promise<Metadata> {
  const chartData = buildSpoonWeightChartData(getAllLures(), getAllBrands());
  return buildPageMetadata({
    title: `スプーンの重さ早見表（メーカー横断ウエイト一覧） | ${SITE_NAME}`,
    description: `エリアトラウト（管理釣り場）用スプーン全${chartData.totalSpoons}シリーズ・${chartData.totalVariations}サイズを0.1g刻みでメーカー横断比較。1.6g前後など探したいウエイト展開や、重さ帯別（マイクロスプーン〜ヘビー）のラインナップから最適なスプーンを見つけられます。`,
    path: '/spoons/weights/',
  });
}

export default function SpoonWeightsPage() {
  const allLures = getAllLures();
  const allBrands = getAllBrands();
  const brandMap = new Map(allBrands.map((b) => [b.id, b.nameJa || b.name]));

  const chartData = buildSpoonWeightChartData(allLures, allBrands);
  const weightGroups = groupSpoonsByWeightRange(allLures, allBrands);

  const breadcrumbItems = [
    { label: 'ルアー一覧', href: '/lures/' },
    { label: 'スプーンの重さ早見表', href: '/spoons/weights/' },
  ];

  const itemListJsonLd = buildItemListJsonLd({
    name: 'エリアトラウト スプーン重さ早見表・ウエイト別一覧',
    description: 'メーカー各社のエリアトラウト用スプーンを重さ帯別に整理した一覧。',
    url: `${SITE_URL}/spoons/weights/`,
    itemListElement: weightGroups.map((g) => ({
      name: `${g.definition.title}（全${g.items.length}件）`,
      description: g.definition.description,
      url: `${SITE_URL}/spoons/weights/#${g.definition.id}`,
    })),
  });

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      {itemListJsonLd && <JsonLd data={itemListJsonLd} />}
      <Breadcrumbs items={breadcrumbItems} />

      {/* ページヘッダー */}
      <Box component="header" sx={{ my: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <ScaleIcon color="primary" sx={{ fontSize: '2rem' }} />
          <Typography variant="h2" component="h1">
            スプーンの重さ早見表（メーカー横断）
          </Typography>
        </Box>
        <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 880, mb: 3 }}>
          エリアトラウトで最もよく探される「1.6g 前後で選べるスプーン」をはじめ、
          各メーカーのスプーン（全{chartData.totalSpoons}シリーズ・全{chartData.totalVariations}サイズ）のウエイト展開を0.1g刻みで横断比較できます。
          目的の重さやシチュエーションに応じた重さ帯から、お好みのスプーンをお探しください。
        </Typography>

        {/* 重さ帯クイックナビ */}
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1,
            p: 2,
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 2,
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mr: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <LayersIcon fontSize="small" color="action" />
            重さ帯別ジャンプ:
          </Typography>
          {SPOON_WEIGHT_RANGES.map((range) => {
            const group = weightGroups.find((g) => g.definition.id === range.id);
            const count = group?.items.length ?? 0;
            return (
              <Button
                key={range.id}
                variant="outlined"
                size="small"
                href={`#${range.id}`}
                endIcon={<ArrowDownwardIcon fontSize="small" />}
                sx={{
                  fontWeight: 600,
                  fontSize: '0.825rem',
                  borderColor: 'divider',
                  color: 'text.primary',
                  '&:hover': {
                    borderColor: 'primary.main',
                    bgcolor: 'rgba(29, 78, 137, 0.04)',
                  },
                }}
              >
                {range.label} ({count}件)
              </Button>
            );
          })}
        </Box>
      </Box>

      {/* 1. 早見表チャート（SVG） */}
      <Box component="section" sx={{ my: 4 }}>
        <SpoonWeightChart data={chartData} />
      </Box>

      <Divider sx={{ my: 5 }} />

      {/* 2. 重さ帯ごとの一覧 */}
      <Box component="section">
        <Box sx={{ mb: 4 }}>
          <Typography variant="h3" component="h2" gutterBottom>
            重さ帯別のスプーン一覧
          </Typography>
          <Typography variant="body2" color="text.secondary">
            マイクロスプーン（〜0.8g）からヘビースプーン（2.5g〜）まで、ウエイト帯ごとの特徴と該当モデルです。
            各カードにはその重さ帯に合致するウエイトを表示しています。
          </Typography>
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {weightGroups.map((group) => {
            const { definition, items } = group;

            return (
              <Box key={definition.id} id={definition.id} component="article" sx={{ scrollMarginTop: '80px' }}>
                <Box
                  sx={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    pb: 1.5,
                    mb: 2,
                    borderBottom: '2px solid',
                    borderColor: 'primary.main',
                  }}
                >
                  <Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                      <Typography variant="h4" component="h3" sx={{ fontWeight: 800 }}>
                        {definition.title}
                      </Typography>
                      <Chip
                        label={`${items.length}モデル`}
                        size="small"
                        color="primary"
                        sx={{ fontWeight: 700 }}
                      />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {definition.description}
                    </Typography>
                  </Box>
                </Box>

                <Grid container spacing={2.5}>
                  {items.map((item) => {
                    const brandName = brandMap.get(item.lure.brandId) || item.brand.name;
                    const matchedVarNames = item.matchedVariations.map((v) => `${v.weightG}g`);

                    return (
                      <Grid key={item.lure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
                          <LureCard
                            lure={toLureListItem(item.lure, brandName)}
                            brandName={brandName}
                            matchedVariations={item.matchedVariations}
                            layout="stacked"
                          />
                          <Box sx={{ mt: 1, px: 0.5 }}>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              該当ウエイト: <strong>{matchedVarNames.join(' / ')}</strong>
                            </Typography>
                          </Box>
                        </Box>
                      </Grid>
                    );
                  })}
                </Grid>
              </Box>
            );
          })}
        </Box>
      </Box>
    </Container>
  );
}
