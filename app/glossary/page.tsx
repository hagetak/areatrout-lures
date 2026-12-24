import React from 'react';
import type { Metadata } from 'next';
import {
  Container,
  Box,
  Typography,
  Paper,
} from '@mui/material';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import LayersIcon from '@mui/icons-material/Layers';
import { AppLink } from '@/src/components/AppLink';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { JsonLd } from '@/src/components/JsonLd';
import {
  getAllGlossaryItems,
  groupGlossaryItemsByKana,
  buildGlossaryJsonLd,
} from '@/lib/glossary';
import { buildPageMetadata } from '@/lib/seo';
import { SITE_NAME } from '@/lib/utils';

export const dynamic = 'force-static';

export const metadata: Metadata = buildPageMetadata({
  title: `エリアトラウト用語集（基本用語・釣り方・ルアー解説） | ${SITE_NAME}`,
  description:
    'エリアトラウト（管理釣り場）のルアー図鑑に出てくる基本用語集。放流、レンジ、ボトム、デッドスロー、バーブレス、ペレットカラーなどの意味を50音順でわかりやすく解説します。',
  path: '/glossary/',
});

export default function GlossaryPage() {
  const allItems = getAllGlossaryItems();
  const groups = groupGlossaryItemsByKana(allItems);
  const itemMap = new Map(allItems.map((item) => [item.slug, item]));
  const jsonLd = buildGlossaryJsonLd(allItems);

  const breadcrumbItems = [
    { label: '用語集', href: '/glossary/' },
  ];

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <JsonLd data={jsonLd} />
      <Breadcrumbs items={breadcrumbItems} />

      {/* ページヘッダー */}
      <Box component="header" sx={{ my: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <MenuBookIcon color="primary" sx={{ fontSize: '2.25rem' }} />
          <Typography variant="h2" component="h1">
            エリアトラウト用語集
          </Typography>
        </Box>
        <Typography variant="body1" color="text.secondary" sx={{ lineHeight: 1.8, mb: 3 }}>
          エリアトラウト（管理釣り場）のルアー図鑑や釣行でよく登場する基本用語集です。
          ルアーの種類・アクション・泳層（レンジ）・巻き方・カラー・フックのレギュレーションなど、
          初めてエリアトラウトに挑戦する方にもわかりやすく50音順で解説しています。
        </Typography>

        {/* 50音クイックナビ */}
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
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 700, mr: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}
          >
            <LayersIcon fontSize="small" color="action" />
            50音別ジャンプ:
          </Typography>
          {groups.map((group) => (
            <AppLink
              key={group.id}
              href={`/glossary/#${group.id}`}
              sx={{
                px: 1.5,
                py: 0.5,
                borderRadius: 1.5,
                bgcolor: 'action.hover',
                fontSize: '0.875rem',
                fontWeight: 600,
                color: 'text.primary',
                textDecoration: 'none',
                '&:hover': {
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                },
              }}
            >
              {group.row} ({group.items.length})
            </AppLink>
          ))}
        </Box>
      </Box>

      {/* 用語一覧（50音グループごと） */}
      <Box component="main">
        {groups.map((group) => (
          <Box component="section" key={group.id} sx={{ mb: 5 }}>
            <Typography
              id={group.id}
              variant="h4"
              component="h2"
              sx={{
                fontWeight: 800,
                fontSize: '1.25rem',
                pb: 1,
                mb: 2.5,
                borderBottom: '2px solid',
                borderColor: 'primary.main',
                scrollMarginTop: '100px',
              }}
            >
              {group.row}
            </Typography>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              {group.items.map((item) => (
                <Paper
                  key={item.slug}
                  variant="outlined"
                  sx={{
                    p: { xs: 2, sm: 2.5 },
                    borderRadius: 2,
                    transition: 'box-shadow 0.2s ease',
                    '&:hover': {
                      boxShadow: 2,
                    },
                  }}
                >
                  <Box sx={{ mb: 1 }}>
                    <Typography
                      id={item.slug}
                      variant="h5"
                      component="h3"
                      sx={{
                        fontWeight: 700,
                        fontSize: { xs: '1.125rem', sm: '1.25rem' },
                        scrollMarginTop: '100px',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 1,
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>{item.term}</span>
                      <Typography
                        component="span"
                        variant="body2"
                        color="text.secondary"
                        sx={{ fontWeight: 400 }}
                      >
                        （{item.reading}）
                      </Typography>
                    </Typography>
                  </Box>

                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ fontWeight: 600, mb: 1, lineHeight: 1.6 }}
                  >
                    {item.short}
                  </Typography>

                  <Typography variant="body2" sx={{ lineHeight: 1.75, color: 'text.primary' }}>
                    {item.body}
                  </Typography>

                  {item.related.length > 0 && (
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 1,
                        mt: 2,
                        pt: 1.5,
                        borderTop: '1px dashed',
                        borderColor: 'divider',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        関連用語:
                      </Typography>
                      {item.related.map((relSlug) => {
                        const relItem = itemMap.get(relSlug);
                        const label = relItem ? relItem.term : relSlug;
                        return (
                          <AppLink
                            key={relSlug}
                            href={`/glossary/#${relSlug}`}
                            underline="hover"
                            sx={{
                              display: 'inline-block',
                              fontSize: '0.8125rem',
                              py: 0.25,
                              px: 1,
                              borderRadius: 1,
                              bgcolor: 'action.hover',
                              color: 'primary.main',
                              fontWeight: 500,
                              '&:hover': {
                                bgcolor: 'primary.main',
                                color: 'primary.contrastText',
                              },
                            }}
                          >
                            {label}
                          </AppLink>
                        );
                      })}
                    </Box>
                  )}
                </Paper>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </Container>
  );
}
