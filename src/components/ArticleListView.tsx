'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  Pagination,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import type { ArticleType } from '@/lib/articleBrief';
import {
  ARTICLE_TYPE_BADGE_STYLES,
  ARTICLE_TYPE_LABELS,
  ARTICLE_TYPE_ORDER,
  formatJapaneseDate,
} from '@/lib/articleMeta';

export interface ArticleListItem {
  slug: string;
  title: string;
  description: string;
  publishedAt: string;
  updatedAt?: string;
  type?: ArticleType;
  tags: string[];
  relatedLureNames: string[];
  readingMinutes: number;
  draft: boolean;
}

export type ArticleTypeFilter = 'all' | ArticleType;

export interface ArticleFilterCriteria {
  type: ArticleTypeFilter;
  tag: string | null;
  query: string;
}

const ARTICLES_PER_PAGE = 12;

/** 記事リストをタイプ・タグ・検索語で絞り込む（純粋関数） */
export function filterArticles(
  articles: readonly ArticleListItem[],
  criteria: ArticleFilterCriteria
): ArticleListItem[] {
  const normalizedQuery = criteria.query.trim().toLowerCase();
  const tokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];

  return articles.filter((a) => {
    if (criteria.type !== 'all' && a.type !== criteria.type) return false;
    if (criteria.tag && !a.tags.includes(criteria.tag)) return false;
    if (tokens.length > 0) {
      const haystack = [
        a.title,
        a.description,
        ...a.tags,
        ...a.relatedLureNames,
        a.type ? ARTICLE_TYPE_LABELS[a.type] : '',
      ]
        .join(' ')
        .toLowerCase();
      for (const token of tokens) {
        if (!haystack.includes(token)) return false;
      }
    }
    return true;
  });
}

/** 記事タイプごとの件数を集計する */
export function countArticlesByType(articles: readonly ArticleListItem[]): Partial<Record<ArticleType, number>> {
  const counts: Partial<Record<ArticleType, number>> = {};
  for (const a of articles) {
    if (!a.type) continue;
    counts[a.type] = (counts[a.type] ?? 0) + 1;
  }
  return counts;
}

/** 出現回数が多い順にタグを集計する */
export function collectPopularTags(
  articles: readonly ArticleListItem[],
  limit = 12
): { tag: string; count: number }[] {
  const map = new Map<string, number>();
  for (const a of articles) {
    for (const t of a.tags) {
      map.set(t, (map.get(t) ?? 0) + 1);
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .slice(0, limit)
    .map(([tag, count]) => ({ tag, count }));
}

export const ArticleListView: React.FC<{ articles: ArticleListItem[] }> = ({ articles }) => {
  const [selectedType, setSelectedType] = useState<ArticleTypeFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const typeCounts = useMemo(() => countArticlesByType(articles), [articles]);
  const availableTypes = useMemo(
    () => ARTICLE_TYPE_ORDER.filter((t) => (typeCounts[t] ?? 0) > 0),
    [typeCounts]
  );
  const popularTags = useMemo(() => collectPopularTags(articles, 12), [articles]);

  const filtered = useMemo(
    () => filterArticles(articles, { type: selectedType, tag: selectedTag, query }),
    [articles, selectedType, selectedTag, query]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / ARTICLES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * ARTICLES_PER_PAGE;
    return filtered.slice(start, start + ARTICLES_PER_PAGE);
  }, [filtered, safePage]);

  const hasActiveFilter = selectedType !== 'all' || selectedTag !== null || query.trim().length > 0;

  const handleSelectType = (next: ArticleTypeFilter) => {
    setSelectedType(next);
    setPage(1);
  };

  const handleToggleTag = (tag: string) => {
    setSelectedTag((prev) => (prev === tag ? null : tag));
    setPage(1);
  };

  const handleQueryChange = (next: string) => {
    setQuery(next);
    setPage(1);
  };

  const handleReset = () => {
    setSelectedType('all');
    setSelectedTag(null);
    setQuery('');
    setPage(1);
  };

  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * ARTICLES_PER_PAGE + 1;
  const endIdx = Math.min(filtered.length, safePage * ARTICLES_PER_PAGE);

  if (articles.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', borderRadius: 2.5 }}>
        <Typography color="text.secondary">記事は準備中です。</Typography>
      </Paper>
    );
  }

  return (
    <Box>
      {/* フィルタ・検索パネル */}
      <Paper
        variant="outlined"
        sx={{
          p: { xs: 2, sm: 2.5 },
          mb: 3.5,
          borderRadius: 2.5,
          bgcolor: 'background.paper',
        }}
      >
        <Stack spacing={2}>
          {/* 記事タイプ別フィルタ + キーワード検索 */}
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              alignItems: { xs: 'stretch', md: 'center' },
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            <Box
              role="group"
              aria-label="記事カテゴリで絞り込み"
              sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}
            >
              <Chip
                label={`すべて (${articles.length})`}
                clickable
                onClick={() => handleSelectType('all')}
                color={selectedType === 'all' ? 'primary' : 'default'}
                variant={selectedType === 'all' ? 'filled' : 'outlined'}
                sx={{ fontWeight: 700 }}
              />
              {availableTypes.map((type) => {
                const active = selectedType === type;
                return (
                  <Chip
                    key={type}
                    label={`${ARTICLE_TYPE_LABELS[type]} (${typeCounts[type] ?? 0})`}
                    clickable
                    onClick={() => handleSelectType(type)}
                    color={active ? 'primary' : 'default'}
                    variant={active ? 'filled' : 'outlined'}
                    sx={{ fontWeight: active ? 700 : 500 }}
                  />
                );
              })}
            </Box>

            <TextField
              size="small"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="キーワード・ルアー名で記事を検索"
              aria-label="記事を検索"
              sx={{ minWidth: { xs: '100%', md: 280 } }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                  endAdornment: query ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="検索語をクリア"
                        onClick={() => handleQueryChange('')}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                },
              }}
            />
          </Box>

          {/* よく使われるタグ */}
          {popularTags.length > 0 && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mr: 0.5, color: 'text.secondary' }}>
                <LocalOfferOutlinedIcon sx={{ fontSize: 16 }} />
                <Typography variant="caption" sx={{ fontWeight: 600 }}>
                  タグ:
                </Typography>
              </Box>
              {popularTags.map(({ tag, count }) => {
                const active = selectedTag === tag;
                return (
                  <Chip
                    key={tag}
                    size="small"
                    label={`${tag} (${count})`}
                    clickable
                    onClick={() => handleToggleTag(tag)}
                    color={active ? 'primary' : 'default'}
                    variant={active ? 'filled' : 'outlined'}
                    sx={{
                      fontSize: '0.75rem',
                      bgcolor: active ? undefined : 'transparent',
                    }}
                  />
                );
              })}
            </Box>
          )}
        </Stack>
      </Paper>

      {/* 件数・リセットバー */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          mb: 2.5,
        }}
      >
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
          {filtered.length > 0
            ? `${filtered.length} 件中 ${startIdx}〜${endIdx} 件を表示`
            : '0 件'}
        </Typography>
        {hasActiveFilter && (
          <Button size="small" variant="text" onClick={handleReset} startIcon={<ClearIcon fontSize="small" />}>
            絞り込みをリセット
          </Button>
        )}
      </Box>

      {/* 記事カード一覧 */}
      {pageItems.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 2.5 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
            条件に一致する記事が見つかりませんでした
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
            キーワードやカテゴリ・タグの絞り込みを緩めてお試しください。
          </Typography>
          <Button variant="outlined" onClick={handleReset}>
            すべての記事を表示する
          </Button>
        </Paper>
      ) : (
        <Grid container spacing={3}>
          {pageItems.map((article) => {
            const badgeStyle = article.type ? ARTICLE_TYPE_BADGE_STYLES[article.type] : null;
            const visibleLures = article.relatedLureNames.slice(0, 3);
            const restLureCount = Math.max(0, article.relatedLureNames.length - visibleLures.length);

            return (
              <Grid key={article.slug} size={{ xs: 12, md: 6 }}>
                <Card
                  variant="outlined"
                  sx={{
                    height: '100%',
                    borderRadius: 2.5,
                    transition: 'transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease',
                    '&:hover': {
                      transform: 'translateY(-2px)',
                      boxShadow: '0 8px 24px rgba(29, 78, 137, 0.10)',
                      borderColor: 'primary.main',
                    },
                  }}
                >
                  <CardActionArea
                    component={Link}
                    href={`/articles/${article.slug}/`}
                    sx={{
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'stretch',
                      justifyContent: 'space-between',
                    }}
                  >
                    <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: { xs: 2.25, sm: 2.75 } }}>
                      {/* メタ行: カテゴリバッジ + 日付 + 読了目安 */}
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 1,
                          mb: 1.5,
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          {article.type && badgeStyle && (
                            <Box
                              component="span"
                              sx={{
                                display: 'inline-block',
                                px: 1.1,
                                py: 0.25,
                                borderRadius: 1,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                bgcolor: badgeStyle.bg,
                                color: badgeStyle.color,
                                border: `1px solid ${badgeStyle.border}`,
                                lineHeight: 1.4,
                              }}
                            >
                              {ARTICLE_TYPE_LABELS[article.type]}
                            </Box>
                          )}
                          {article.draft && (
                            <Chip label="下書き" size="small" color="warning" sx={{ height: 20, fontSize: '0.7rem' }} />
                          )}
                        </Box>

                        <Box
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 1.25,
                            color: 'text.secondary',
                            fontSize: '0.75rem',
                          }}
                        >
                          <span>{formatJapaneseDate(article.updatedAt || article.publishedAt)}</span>
                          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.35 }}>
                            <AccessTimeIcon sx={{ fontSize: 14 }} />
                            約{article.readingMinutes}分
                          </Box>
                        </Box>
                      </Box>

                      {/* タイトル */}
                      <Typography
                        variant="h6"
                        component="h2"
                        sx={{
                          fontWeight: 700,
                          fontSize: { xs: '1.05rem', sm: '1.12rem' },
                          lineHeight: 1.45,
                          mb: 1.25,
                          color: 'text.primary',
                        }}
                      >
                        {article.title}
                      </Typography>

                      {/* 概要 */}
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{
                          lineHeight: 1.75,
                          mb: 2,
                          display: '-webkit-box',
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {article.description}
                      </Typography>

                      {/* 紹介ルアー（最大3件） */}
                      {visibleLures.length > 0 && (
                        <Box
                          sx={{
                            mt: 'auto',
                            mb: 1.5,
                            px: 1.25,
                            py: 0.85,
                            borderRadius: 1.5,
                            bgcolor: 'rgba(29, 78, 137, 0.04)',
                            border: '1px solid rgba(29, 78, 137, 0.12)',
                          }}
                        >
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.5 }}>
                            <Box component="span" sx={{ fontWeight: 700, color: 'primary.main', mr: 0.75 }}>
                              登場ルアー:
                            </Box>
                            {visibleLures.join(' / ')}
                            {restLureCount > 0 ? ` ほか${restLureCount}本` : ''}
                          </Typography>
                        </Box>
                      )}

                      {/* 下部: タグ + 読むリンク表現 */}
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'flex-end',
                          justifyContent: 'space-between',
                          gap: 1,
                          pt: 0.5,
                          mt: visibleLures.length > 0 ? 0 : 'auto',
                        }}
                      >
                        <Box sx={{ display: 'flex', gap: 0.6, flexWrap: 'wrap' }}>
                          {article.tags.slice(0, 4).map((t) => (
                            <Chip
                              key={t}
                              label={`#${t}`}
                              size="small"
                              variant="outlined"
                              sx={{ height: 22, fontSize: '0.72rem', color: 'text.secondary' }}
                            />
                          ))}
                        </Box>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.35,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            color: 'primary.main',
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          記事を読む
                          <ArrowForwardIcon sx={{ fontSize: 15 }} />
                        </Box>
                      </Box>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* ページネーション */}
      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <Pagination
            count={totalPages}
            page={safePage}
            onChange={(_, nextPage) => {
              setPage(nextPage);
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            color="primary"
            shape="rounded"
          />
        </Box>
      )}
    </Box>
  );
};
