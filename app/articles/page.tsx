import type { Metadata } from 'next';
import { Box, Card, CardActionArea, CardContent, Chip, Container, Grid, Typography } from '@mui/material';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { getAllArticles } from '@/lib/articles';
import { formatJapaneseDate } from '@/lib/articleSeo';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME } from '@/lib/utils';

export function generateMetadata(): Metadata {
  return buildPageMetadata({
    path: '/articles/',
    title: `記事一覧（ルアーの選び方・比較） | ${SITE_NAME}`,
    description: `${SITE_NAME}の記事一覧です。ルアーの選び方、定番どうしの違い、場面ごとの使い分けを、収録データをもとにまとめています。`,
    // 記事が1本もないうちは中身の薄いページとして評価されないよう検索対象から外す
    noindex: getAllArticles().length === 0,
  });
}

export default function ArticlesPage() {
  const articles = getAllArticles();
  return (
    <Container maxWidth="lg">
      <Breadcrumbs items={[{ label: '記事', href: '/articles/' }]} />
      <Box sx={{ my: 4 }}>
        <Typography variant="h3" component="h1" gutterBottom>
          記事
        </Typography>
        {articles.length === 0 ? (
          <Typography color="text.secondary">記事は準備中です。</Typography>
        ) : (
          <Grid container spacing={3}>
            {articles.map((a) => (
              <Grid key={a.slug} size={{ xs: 12, md: 6 }}>
                <Card variant="outlined" sx={{ height: '100%' }}>
                  <CardActionArea href={`/articles/${a.slug}/`} sx={{ height: '100%' }}>
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        {formatJapaneseDate(a.updatedAt || a.publishedAt)}
                        {a.draft && '（下書き・本番には出ません）'}
                      </Typography>
                      <Typography variant="h6" component="h2" sx={{ my: 1 }}>
                        {a.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                        {a.description}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {a.tags.map((t) => (
                          <Chip key={t} label={t} size="small" />
                        ))}
                      </Box>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    </Container>
  );
}
