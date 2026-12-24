// This is a Server Component
import React from 'react';
import type { Metadata } from 'next';
import { Box, Button, Card, CardActionArea, CardContent, Container, Divider, Grid, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { getAllLures, getListedBrands } from '@/lib/data';
import { Article, getAllArticles } from '@/lib/articles';
import { ARTICLE_TYPE_BADGE_STYLES, ARTICLE_TYPE_LABELS, formatJapaneseDate } from '@/lib/articleMeta';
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

/** トップページ向けに featured 優先・タイプが偏りにくいよう最大4件選ぶ */
function pickHomeArticles(articles: Article[], limit = 4): Article[] {
  if (articles.length <= limit) return articles;
  const picked: Article[] = [];
  const usedSlugs = new Set<string>();

  for (const a of articles) {
    if (picked.length >= limit) break;
    if (a.featured) {
      picked.push(a);
      usedSlugs.add(a.slug);
    }
  }

  const seenTypes = new Set(picked.map((a) => a.type).filter(Boolean));
  for (const a of articles) {
    if (picked.length >= limit) break;
    if (usedSlugs.has(a.slug)) continue;
    if (a.type && !seenTypes.has(a.type)) {
      picked.push(a);
      usedSlugs.add(a.slug);
      seenTypes.add(a.type);
    }
  }

  for (const a of articles) {
    if (picked.length >= limit) break;
    if (usedSlugs.has(a.slug)) continue;
    picked.push(a);
    usedSlugs.add(a.slug);
  }
  return picked;
}

export default function HomePage() {
  let allLures: Lure[] = [];
  let allBrands: Brand[] = [];
  let allArticles: Article[] = [];
  let error: string | null = null;

  try {
    allLures = getAllLures();
    allBrands = getListedBrands();
    allArticles = getAllArticles();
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

  const homeArticles = pickHomeArticles(allArticles, 4);

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
      <JsonLd data={generateWebSiteJsonLd()} />
      <HeroSection />

      <Box id="comparison-tool" sx={{ mt: { xs: 3, md: 5 } }}>
        <LureComparisonTool lures={toLureListItems(allLures, allBrands)} brands={allBrands.map(toBrandListItem)} />
      </Box>

      {homeArticles.length > 0 && (
        <Box component="section" sx={{ mt: { xs: 6, md: 8 } }} aria-labelledby="home-articles-heading">
          <Divider sx={{ mb: 4 }} />
          <Box
            sx={{
              display: 'flex',
              alignItems: { xs: 'flex-start', sm: 'center' },
              justifyContent: 'space-between',
              flexDirection: { xs: 'column', sm: 'row' },
              gap: 1.5,
              mb: 3,
            }}
          >
            <Box>
              <Typography id="home-articles-heading" variant="h5" component="h2" sx={{ fontWeight: 800 }}>
                エリアトラウトルアーの選び方・比較記事
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                収録データをもとに定番モデルの比較や状況ごとの選び方を解説しています（全{allArticles.length}本）。
              </Typography>
            </Box>
            <Button
              href="/articles/"
              variant="outlined"
              endIcon={<ArrowForwardIcon />}
              sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}
            >
              すべての記事を見る
            </Button>
          </Box>

          <Grid container spacing={2.5}>
            {homeArticles.map((article) => {
              const badgeStyle = article.type ? ARTICLE_TYPE_BADGE_STYLES[article.type] : null;
              return (
                <Grid key={article.slug} size={{ xs: 12, sm: 6 }}>
                  <Card
                    variant="outlined"
                    sx={{
                      height: '100%',
                      borderRadius: 2.5,
                      transition: 'transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease',
                      '&:hover': {
                        transform: 'translateY(-2px)',
                        boxShadow: '0 8px 20px rgba(29, 78, 137, 0.08)',
                        borderColor: 'primary.main',
                      },
                    }}
                  >
                    <CardActionArea href={`/articles/${article.slug}/`} sx={{ height: '100%' }}>
                      <CardContent sx={{ p: 2.5 }}>
                        <Box
                          sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                            mb: 1.25,
                          }}
                        >
                          {article.type && badgeStyle ? (
                            <Box
                              component="span"
                              sx={{
                                display: 'inline-block',
                                px: 1,
                                py: 0.2,
                                borderRadius: 1,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                bgcolor: badgeStyle.bg,
                                color: badgeStyle.color,
                                border: `1px solid ${badgeStyle.border}`,
                              }}
                            >
                              {ARTICLE_TYPE_LABELS[article.type]}
                            </Box>
                          ) : (
                            <span />
                          )}
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}
                          >
                            <span>{formatJapaneseDate(article.updatedAt || article.publishedAt)}</span>
                            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.3 }}>
                              <AccessTimeIcon sx={{ fontSize: 13 }} />
                              約{article.readingMinutes}分
                            </Box>
                          </Typography>
                        </Box>
                        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, lineHeight: 1.45, mb: 0.75 }}>
                          {article.title}
                        </Typography>
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{
                            lineHeight: 1.7,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {article.description}
                        </Typography>
                      </CardContent>
                    </CardActionArea>
                  </Card>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      )}
    </Container>
  );
}
