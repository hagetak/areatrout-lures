import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Box, Button, Chip, Container, Divider, Typography } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { JsonLd } from '@/src/components/JsonLd';
import { MarkdownContent } from '@/src/components/MarkdownContent';
import { ARTICLE_TYPE_BADGE_STYLES, ARTICLE_TYPE_LABELS } from '@/lib/articleMeta';
import { getAllArticles, getArticleBySlug } from '@/lib/articles';
import { articleMetadata, formatJapaneseDate, generateArticleJsonLd } from '@/lib/articleSeo';
import { buildFaqJsonLd } from '@/lib/jsonld';
import { buildPageMetadata } from '@/lib/seo';
import { parseMarkdown } from '@/lib/markdown';

export const dynamicParams = false;

/**
 * output: 'export' は動的ルートが0件だとビルドエラーになる（doc/integration.md の注意）。
 * 公開記事が1本もない間はダミーを1件だけ作り、noindex の「見つかりません」にする（一覧・サイトマップには出さない）。
 */
const PLACEHOLDER_SLUG = '__placeholder__';

export function generateStaticParams(): { slug: string }[] {
  const articles = getAllArticles();
  return articles.length > 0 ? articles.map((a) => ({ slug: a.slug })) : [{ slug: PLACEHOLDER_SLUG }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = slug === PLACEHOLDER_SLUG ? undefined : getArticleBySlug(slug);
  if (!article) return buildPageMetadata({ path: '/articles/', title: '記事', description: '記事', noindex: true });
  return articleMetadata(article);
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = slug === PLACEHOLDER_SLUG ? undefined : getArticleBySlug(slug);
  if (!article) notFound();

  const faqJsonLd = buildFaqJsonLd(article.faqs);
  // 記事の末尾にまとめて出す関連ルアー（本文に埋め込んだものも含む）
  const related = article.relatedLures.length ? `::lures[${article.relatedLures.slice(0, 6).join(',')}]` : '';

  const badgeStyle = article.type ? ARTICLE_TYPE_BADGE_STYLES[article.type] : null;

  return (
    <Container maxWidth="md">
      <JsonLd data={generateArticleJsonLd(article)} />
      {faqJsonLd && <JsonLd data={faqJsonLd} />}
      <Breadcrumbs
        items={[
          { label: '記事一覧', href: '/articles/' },
          { label: article.title, href: `/articles/${article.slug}/` },
        ]}
      />
      <Box component="article" sx={{ my: 4 }}>
        <Box component="header" sx={{ mb: 4, pb: 3, borderBottom: 1, borderColor: 'divider' }}>
          {article.type && badgeStyle && (
            <Box sx={{ mb: 1.5 }}>
              <Box
                component="span"
                sx={{
                  display: 'inline-block',
                  px: 1.25,
                  py: 0.3,
                  borderRadius: 1,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  bgcolor: badgeStyle.bg,
                  color: badgeStyle.color,
                  border: `1px solid ${badgeStyle.border}`,
                }}
              >
                {ARTICLE_TYPE_LABELS[article.type]}
              </Box>
            </Box>
          )}
          <Typography variant="h3" component="h1" sx={{ fontSize: { xs: '1.6rem', sm: '2.1rem' }, lineHeight: 1.4, mb: 2 }}>
            {article.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center' }}>
            <span>公開: {formatJapaneseDate(article.publishedAt)}</span>
            {article.updatedAt && <span>／ 更新: {formatJapaneseDate(article.updatedAt)}</span>}
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
              <AccessTimeIcon sx={{ fontSize: 15 }} />
              読了目安 約{article.readingMinutes}分
            </Box>
            {article.draft && <span>（下書き・本番には出ません）</span>}
          </Typography>
          {article.tags.length > 0 && (
            <Box sx={{ mt: 2, display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
              {article.tags.map((t) => (
                <Chip key={t} label={`#${t}`} size="small" variant="outlined" />
              ))}
            </Box>
          )}
        </Box>

        <MarkdownContent blocks={article.blocks} />

        {related && (
          <Box component="section" sx={{ mt: 6 }}>
            <Typography variant="h4" component="h2" gutterBottom>
              この記事で紹介したルアー
            </Typography>
            <MarkdownContent blocks={parseMarkdown(related)} />
          </Box>
        )}

        <Divider sx={{ my: 5 }} />
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Button href="/articles/" variant="outlined" startIcon={<ArrowBackIcon />}>
            記事一覧へ戻る
          </Button>
        </Box>
      </Box>
    </Container>
  );
}
