import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  Container,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  CardActionArea,
  Chip,
  Button,
  Divider,
} from '@mui/material';
import WbTwilightRoundedIcon from '@mui/icons-material/WbTwilightRounded';
import TuneIcon from '@mui/icons-material/Tune';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { JsonLd } from '@/src/components/JsonLd';
import { LureCard } from '@/src/components/LureCard';
import { ScenarioBar } from '@/src/components/ScenarioBar';
import { getAllBrands, getAllLures } from '@/lib/data';
import { toLureListItems } from '@/lib/listData';
import { buildItemListJsonLd } from '@/lib/jsonld';
import {
  MIN_SCENARIO_LURES,
  findScenario,
  getLuresForScenario,
  getScenariosWithMinLures,
  groupScenarioLuresByCategory,
} from '@/lib/scenarios';
import { buildPageMetadata } from '@/lib/seo';
import {
  CATEGORY_LABELS,
  SWIM_RANGE_LABELS,
  RETRIEVE_STYLE_LABELS,
} from '@/lib/labels';
import { SITE_NAME, SITE_URL } from '@/lib/utils';

// 静的エクスポートのため、該当が5件以上のシナリオのみを生成する
export const dynamicParams = false;

function getScenarioData() {
  const brands = getAllBrands();
  const lures = toLureListItems(getAllLures(), brands);
  return { brands, lures };
}

export function generateStaticParams(): { id: string }[] {
  const { brands, lures } = getScenarioData();
  return getScenariosWithMinLures(lures, brands, MIN_SCENARIO_LURES).map((s) => ({ id: s.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const scenario = findScenario(id);
  if (!scenario) return {};

  const { brands, lures: allLures } = getScenarioData();
  const lures = getLuresForScenario(scenario, allLures, brands);
  if (lures.length < MIN_SCENARIO_LURES) return {};

  const title = `${scenario.label}におすすめのエリアトラウトルアー一覧（全${lures.length}件） | ${SITE_NAME}`;
  const description = `${scenario.label}の状況に効果的なエリアトラウトルアー全${lures.length}件を種類別に紹介。${scenario.description}`;

  return buildPageMetadata({
    title,
    description,
    path: `/scenarios/${scenario.id}/`,
  });
}

export default async function ScenarioDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const scenario = findScenario(id);
  if (!scenario) notFound();

  const { brands, lures: allLures } = getScenarioData();
  const lures = getLuresForScenario(scenario, allLures, brands);
  if (lures.length < MIN_SCENARIO_LURES) notFound();

  const brandMap = new Map(brands.map((b) => [b.id, b.nameJa || b.name]));

  const grouped = groupScenarioLuresByCategory(lures);
  const otherScenarios = getScenariosWithMinLures(allLures, brands, MIN_SCENARIO_LURES).filter(
    (s) => s.id !== scenario.id
  );

  const itemListJsonLd = buildItemListJsonLd({
    name: `${scenario.label}におすすめのエリアトラウトルアー`,
    description: scenario.description,
    url: `${SITE_URL}/scenarios/${scenario.id}/`,
    itemListElement: lures.map((lure) => ({
      name: lure.nameJa || lure.name,
      url: `${SITE_URL}/lures/${lure.slug}/`,
      image: lure.image ? `${SITE_URL}${lure.image}` : undefined,
    })),
  });

  const breadcrumbItems = [
    { label: 'ルアー一覧', href: '/lures/' },
    { label: scenario.label, href: `/scenarios/${scenario.id}/` },
  ];

  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <JsonLd data={itemListJsonLd} />
      <Breadcrumbs items={breadcrumbItems} />

      {/* ページヘッダー */}
      <Box
        component="header"
        sx={{
          my: 4,
          p: { xs: 2.5, sm: 4 },
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 3,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <WbTwilightRoundedIcon sx={{ fontSize: 28, color: 'secondary.main' }} />
          <Typography variant="overline" color="secondary.main" sx={{ fontWeight: 700, letterSpacing: 1.2 }}>
            シチュエーション別おすすめルアー
          </Typography>
        </Box>

        <Typography variant="h3" component="h1" gutterBottom sx={{ fontWeight: 800, fontSize: { xs: '1.75rem', sm: '2.25rem' } }}>
          {scenario.label}
        </Typography>

        <Typography variant="body1" color="text.secondary" sx={{ mb: 3, lineHeight: 1.8, maxWidth: 800 }}>
          {scenario.description}
        </Typography>

        {/* 絞り込み目安条件のサマリー */}
        <Box
          sx={{
            p: 2,
            bgcolor: 'action.hover',
            borderRadius: 2,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
            選び方の目安条件:
          </Typography>

          {scenario.categories && scenario.categories.length > 0 && (
            <Chip
              label={`種類: ${scenario.categories.map((c) => CATEGORY_LABELS[c] ?? c).join('・')}`}
              size="small"
              variant="outlined"
              color="primary"
            />
          )}

          {scenario.weightRange && (
            <Chip
              label={`自重: ${scenario.weightRange.begin}g 〜 ${scenario.weightRange.end}g`}
              size="small"
              variant="outlined"
              color="primary"
            />
          )}

          {scenario.swimRanges && scenario.swimRanges.length > 0 && (
            <Chip
              label={`泳層: ${scenario.swimRanges.map((r) => SWIM_RANGE_LABELS[r] ?? r).join('・')}`}
              size="small"
              variant="outlined"
              color="primary"
            />
          )}

          {scenario.retrieveStyles && scenario.retrieveStyles.length > 0 && (
            <Chip
              label={`操作: ${scenario.retrieveStyles.map((s) => RETRIEVE_STYLE_LABELS[s] ?? s).join('・')}`}
              size="small"
              variant="outlined"
              color="primary"
            />
          )}

          <Chip
            label={`該当 ${lures.length} 件`}
            size="small"
            color="secondary"
            sx={{ fontWeight: 700, ml: 'auto' }}
          />
        </Box>

        <Box sx={{ mt: 2.5, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Link href="/lures/" style={{ textDecoration: 'none' }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<TuneIcon />}
            >
              条件を変えて比較ツールで探す
            </Button>
          </Link>
        </Box>
      </Box>

      {/* 該当ルアー一覧（種類ごとにまとめる） */}
      <Box component="main" sx={{ my: 4 }}>
        <Typography variant="h4" component="h2" gutterBottom sx={{ fontWeight: 700, mb: 3 }}>
          該当するエリアトラウトルアー一覧（全{lures.length}件）
        </Typography>

        {grouped.map((group) => (
          <Box key={group.category} component="section" sx={{ mb: 5 }}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'baseline',
                gap: 1.5,
                mb: 2,
                pb: 1,
                borderBottom: '2px solid',
                borderColor: 'secondary.light',
              }}
            >
              <Typography variant="h5" component="h3" sx={{ fontWeight: 700 }}>
                {group.categoryLabel}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {group.lures.length}件
              </Typography>
            </Box>

            <Grid container spacing={3}>
              {group.lures.map((lure) => (
                <Grid key={lure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                  <LureCard
                    lure={lure}
                    brandName={brandMap.get(lure.brandId) ?? lure.brandId}
                    matchedVariations={lure.matchedVariations}
                    layout="stacked"
                  />
                </Grid>
              ))}
            </Grid>
          </Box>
        ))}
      </Box>

      <Divider sx={{ my: 6 }} />

      {/* ほかのシナリオへのリンク */}
      <Box component="section" sx={{ my: 4 }}>
        <Typography variant="h4" component="h2" gutterBottom sx={{ fontWeight: 700, mb: 1 }}>
          ほかのシチュエーションから探す
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          管理釣り場での時間帯や魚の活性に応じたおすすめルアーのプリセットです。
        </Typography>

        <Box sx={{ mb: 3 }}>
          <ScenarioBar activeScenario={scenario.id} asLinks />
        </Box>

        <Grid container spacing={2}>
          {otherScenarios.map((other) => {
            const otherLures = getLuresForScenario(other, allLures, brands);
            return (
              <Grid key={other.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                <Card
                  variant="outlined"
                  sx={{
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'border-color 0.2s, box-shadow 0.2s',
                    '&:hover': {
                      borderColor: 'secondary.main',
                      boxShadow: '0 4px 12px rgba(29, 78, 137, 0.08)',
                    },
                  }}
                >
                  <Link
                    href={`/scenarios/${other.id}/`}
                    style={{ textDecoration: 'none', color: 'inherit', display: 'flex', flex: 1, flexDirection: 'column' }}
                  >
                    <CardActionArea
                      sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}
                    >
                      <CardContent sx={{ p: 0, width: '100%', flex: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                            {other.label}
                          </Typography>
                          <Chip label={`${otherLures.length}件`} size="small" color="default" />
                        </Box>
                        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                          {other.description}
                        </Typography>
                      </CardContent>
                      <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 0.5, color: 'secondary.main' }}>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          ルアーを見る
                        </Typography>
                        <ArrowForwardIcon sx={{ fontSize: 14 }} />
                      </Box>
                    </CardActionArea>
                  </Link>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      </Box>
    </Container>
  );
}
