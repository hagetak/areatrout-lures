import React from 'react';
import type { Metadata } from 'next';
import { Box, Container, Divider, Paper, Typography } from '@mui/material';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { PageBanner } from '@/src/components/PageBanner';
import { JsonLd } from '@/src/components/JsonLd';
import { AppLink } from '@/src/components/AppLink';
import { ArticleListItem, ArticleListView } from '@/src/components/ArticleListView';
import { ARTICLE_TYPE_LABELS, ARTICLE_TYPE_ORDER, getAllArticles } from '@/lib/articles';
import { generateArticleListJsonLd } from '@/lib/articleSeo';
import { getAllLures } from '@/lib/data';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME } from '@/lib/utils';

export function generateMetadata(): Metadata {
  const articles = getAllArticles();
  const countSuffix = articles.length > 0 ? `（${articles.length}本）` : '';
  return buildPageMetadata({
    path: '/articles/',
    title: `エリアトラウトルアーの選び方・比較記事一覧${countSuffix} | ${SITE_NAME}`,
    description: `${SITE_NAME}の記事一覧です。定番スプーン・クランク・ミノー・ボトム系ルアーどうしの比較、放流直後や日中のスレ対策など場面ごとの選び方、重さや浮力・カラーの使い分けを収録データをもとにまとめています。`,
    // 記事が1本もないうちは中身の薄いページとして評価されないよう検索対象から外す
    noindex: articles.length === 0,
  });
}

export default function ArticlesPage() {
  const articles = getAllArticles();
  const lureNameBySlug = new Map(getAllLures().map((l) => [l.slug, l.nameJa || l.name]));

  const items: ArticleListItem[] = articles.map((a) => ({
    slug: a.slug,
    title: a.title,
    description: a.description,
    publishedAt: a.publishedAt,
    updatedAt: a.updatedAt,
    type: a.type,
    tags: a.tags,
    relatedLureNames: a.relatedLures
      .map((s) => lureNameBySlug.get(s))
      .filter((name): name is string => Boolean(name)),
    readingMinutes: a.readingMinutes,
    draft: a.draft,
  }));

  // 下部索引（カテゴリ別）: ページネーション外の全記事にも1クリックで到達できる
  const groupedByType = ARTICLE_TYPE_ORDER.map((type) => ({
    type,
    label: ARTICLE_TYPE_LABELS[type],
    articles: items.filter((a) => a.type === type),
  })).filter((g) => g.articles.length > 0);
  const uncategorized = items.filter((a) => !a.type);

  return (
    <Container maxWidth="lg">
      {articles.length > 0 && <JsonLd data={generateArticleListJsonLd(articles)} />}
      <Breadcrumbs items={[{ label: '記事一覧', href: '/articles/' }]} />
      <Box sx={{ my: 4 }}>
        <PageBanner
          eyebrow={articles.length > 0 ? `全 ${articles.length} 本の解説・比較記事` : '解説・比較記事'}
          title="エリアトラウトルアーの選び方・比較記事"
          description="収録スペックデータをもとに、定番モデルどうしの違い、放流直後〜日中のタフコンディションなど場面ごとの選び方、重さや浮力・カラーの使い分けを整理した記事一覧です。カテゴリ・タグ・キーワードから気になるテーマを探せます。"
          imageSrc="/art/site/banner-lures.webp"
        />

        <ArticleListView articles={items} />

        {/* カテゴリ別の全記事索引（クローラ・ユーザー双方が全記事へ1クリックで到達可能） */}
        {items.length > 0 && (
          <Box component="section" sx={{ mt: 6 }} aria-labelledby="all-articles-index-heading">
            <Divider sx={{ mb: 4 }} />
            <Typography id="all-articles-index-heading" variant="h5" component="h2" gutterBottom sx={{ fontWeight: 700 }}>
              カテゴリ別・全記事索引（全{items.length}本）
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              公開されているすべての解説・比較記事への直接リンク一覧です。
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
                gap: 2.5,
              }}
            >
              {groupedByType.map((group) => (
                <Paper key={group.type} variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
                  <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, mb: 1.25, color: 'primary.main' }}>
                    {group.label}（{group.articles.length}本）
                  </Typography>
                  <Box component="ul" sx={{ m: 0, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                    {group.articles.map((a) => (
                      <Box component="li" key={a.slug} sx={{ fontSize: '0.875rem', lineHeight: 1.5 }}>
                        <AppLink href={`/articles/${a.slug}/`} underline="hover" color="text.primary">
                          {a.title}
                        </AppLink>
                      </Box>
                    ))}
                  </Box>
                </Paper>
              ))}
              {uncategorized.length > 0 && (
                <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
                  <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, mb: 1.25, color: 'primary.main' }}>
                    その他の記事（{uncategorized.length}本）
                  </Typography>
                  <Box component="ul" sx={{ m: 0, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                    {uncategorized.map((a) => (
                      <Box component="li" key={a.slug} sx={{ fontSize: '0.875rem', lineHeight: 1.5 }}>
                        <AppLink href={`/articles/${a.slug}/`} underline="hover" color="text.primary">
                          {a.title}
                        </AppLink>
                      </Box>
                    ))}
                  </Box>
                </Paper>
              )}
            </Box>
          </Box>
        )}
      </Box>
    </Container>
  );
}
