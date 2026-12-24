import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Container,
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Chip,
  Button,
  Divider,
  Paper,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import PhishingIcon from '@mui/icons-material/Phishing';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import LayersIcon from '@mui/icons-material/Layers';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { JsonLd } from '@/src/components/JsonLd';
import { LureCard } from '@/src/components/LureCard';
import { getAllBrands, getAllLures } from '@/lib/data';
import { toLureListItems } from '@/lib/listData';
import { buildStarterSets, type StarterItem } from '@/lib/starter';
import { buildItemListJsonLd } from '@/lib/jsonld';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME, SITE_URL } from '@/lib/utils';

export const dynamic = 'force-static';

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: `初めてのスターターセット（おすすめのルアーの揃え方） | ${SITE_NAME}`,
    description:
      '初めて管理釣り場（エリアトラウト）に行く人向けのスターターセット。「スプーン中心の5本」と「スプーン＋プラグの7本」の2つのセットを、自重の分散や泳層（表層・中層・ボトム）のバランスに基づいて選定して紹介します。',
    path: '/starter/',
  });
}

export default function StarterPage() {
  const allBrands = getAllBrands();
  const allLures = getAllLures();
  const lureListItems = toLureListItems(allLures, allBrands);
  const brandMap = new Map(allBrands.map((b) => [b.id, b.nameJa || b.name]));

  const { spoonSet, spoonPlugSet } = buildStarterSets(lureListItems);

  const breadcrumbItems = [
    { label: 'ホーム', href: '/' },
    { label: '初めてのスターターセット', href: '/starter/' },
  ];

  const itemListJsonLd = buildItemListJsonLd({
    name: 'エリアトラウト 初めてのスターターセット',
    description:
      '初心者向けにスプーンの重さローテーションとプラグの泳層バランスを考慮して組まれたスターターセット一覧。',
    url: `${SITE_URL}/starter/`,
    itemListElement: [
      {
        name: `${spoonSet.title}（全${spoonSet.items.length}本）`,
        description: spoonSet.description,
        url: `${SITE_URL}/starter/#spoon-5`,
      },
      {
        name: `${spoonPlugSet.title}（全${spoonPlugSet.items.length}本）`,
        description: spoonPlugSet.description,
        url: `${SITE_URL}/starter/#spoon-plug-7`,
      },
    ],
  });

  const renderLureItem = (item: StarterItem<(typeof lureListItems)[number]>, index: number) => {
    const brandName = brandMap.get(item.lure.brandId) || item.lure.brandId;
    const matchedVariations = item.matchedVariation ? [item.matchedVariation] : undefined;

    return (
      <Box key={item.lure.slug} sx={{ mb: 4 }}>
        <Paper
          variant="outlined"
          sx={{
            p: 1.5,
            mb: 1.5,
            bgcolor: 'primary.50',
            borderColor: 'primary.200',
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'flex-start', sm: 'center' },
            gap: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Chip
              label={`${index + 1}本目: ${item.role}`}
              size="small"
              color="primary"
              sx={{ fontWeight: 'bold' }}
            />
          </Box>
          <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 500 }}>
            {item.reason}
          </Typography>
        </Paper>
        <LureCard
          lure={item.lure}
          brandName={brandName}
          matchedVariations={matchedVariations}
          layout="row"
        />
      </Box>
    );
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Breadcrumbs items={breadcrumbItems} />
      <JsonLd data={itemListJsonLd} />

      {/* ヒーローセクション */}
      <Box sx={{ mb: 5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <AutoAwesomeIcon color="primary" sx={{ fontSize: 36 }} />
          <Typography variant="h1" component="h1" sx={{ fontSize: { xs: '1.75rem', md: '2.25rem' }, fontWeight: 'bold' }}>
            初めてのエリアトラウト スターターセット
          </Typography>
        </Box>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 3, lineHeight: 1.8 }}>
          初めて管理釣り場（エリアトラウト）に行く人が「最初に何を何本そろえればいいか」を一目で迷わず選べる入門セットです。
          スプーンは自重の異なるものを重い順に散らし、プラグは表層・中層・ボトムの各レンジを網羅できるよう決まりに沿って選定しています。
        </Typography>

        {/* セット概要ナビゲーションカード */}
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <PhishingIcon color="primary" />
                  <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 'bold' }}>
                    {spoonSet.title}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {spoonSet.description}
                </Typography>
                <Link href="#spoon-5" style={{ textDecoration: 'none' }}>
                  <Button
                    variant="outlined"
                    startIcon={<ArrowDownwardIcon />}
                    size="small"
                  >
                    5本セットを見る
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, sm: 6 }}>
            <Card variant="outlined" sx={{ height: '100%', bgcolor: 'background.paper', display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flexGrow: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                  <LayersIcon color="secondary" />
                  <Typography variant="h2" sx={{ fontSize: '1.25rem', fontWeight: 'bold' }}>
                    {spoonPlugSet.title}
                  </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  {spoonPlugSet.description}
                </Typography>
                <Link href="#spoon-plug-7" style={{ textDecoration: 'none' }}>
                  <Button
                    variant="outlined"
                    color="secondary"
                    startIcon={<ArrowDownwardIcon />}
                    size="small"
                  >
                    7本セットを見る
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>

      <Divider sx={{ my: 4 }} />

      {/* セット1: スプーン中心の5本 */}
      <Box id="spoon-5" component="section" sx={{ mb: 6, scrollMarginTop: 80 }}>
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
            <PhishingIcon color="primary" sx={{ fontSize: 28 }} />
            <Typography variant="h2" component="h2" sx={{ fontSize: { xs: '1.5rem', md: '1.75rem' }, fontWeight: 'bold' }}>
              {spoonSet.title}
            </Typography>
          </Box>
          <Typography variant="body1" color="text.secondary">
            {spoonSet.description}
          </Typography>
        </Box>

        <Box>
          {spoonSet.items.map((item, index) => renderLureItem(item, index))}
        </Box>
      </Box>

      <Divider sx={{ my: 5 }} />

      {/* セット2: スプーン＋プラグの7本 */}
      <Box id="spoon-plug-7" component="section" sx={{ mb: 6, scrollMarginTop: 80 }}>
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
            <LayersIcon color="secondary" sx={{ fontSize: 28 }} />
            <Typography variant="h2" component="h2" sx={{ fontSize: { xs: '1.5rem', md: '1.75rem' }, fontWeight: 'bold' }}>
              {spoonPlugSet.title}
            </Typography>
          </Box>
          <Typography variant="body1" color="text.secondary">
            {spoonPlugSet.description}
          </Typography>
        </Box>

        <Box>
          {spoonPlugSet.items.map((item, index) => renderLureItem(item, index))}
        </Box>
      </Box>

      <Divider sx={{ my: 5 }} />

      {/* 初めての人向けの選び方・ローテーションのコツ */}
      <Box component="section" sx={{ p: { xs: 2.5, md: 3.5 }, bgcolor: 'grey.50', borderRadius: 2 }}>
        <Typography variant="h3" sx={{ fontSize: '1.25rem', fontWeight: 'bold', mb: 2 }}>
          初心者向けルアーローテーションの基本
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
              <CheckIcon color="primary" sx={{ mt: 0.25 }} />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 0.5 }}>
                  スプーンは「重いものから軽いものへ」投げる
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  放流直後や朝イチは重め（2.0g前後）のスプーンでテンポよく探り、アタリが減ってきたら1.5g→1.0g→マイクロへと徐々にサイズを落として喰わせます。
                </Typography>
              </Box>
            </Box>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
              <CheckIcon color="secondary" sx={{ mt: 0.25 }} />
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 0.5 }}>
                  スプーンで釣れない時間帯はプラグで泳層を直撃
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  水面で魚が跳ねているときは表層プラグ、日中のタフな時間帯は一定層をゆっくり引ける中層クランク、寒さやプレッシャーで底に沈んだ魚にはボトムプラグが有効です。
                </Typography>
              </Box>
            </Box>
          </Grid>
        </Grid>
      </Box>
    </Container>
  );
}
