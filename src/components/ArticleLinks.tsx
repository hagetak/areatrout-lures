import React from 'react';
import { Box, Typography } from '@mui/material';
import { AppLink } from './AppLink';
import type { Article } from '@/lib/articles';

/** ルアー詳細の下に出す「このルアーを紹介している記事」（記事が無ければ何も出さない） */
export const ArticleLinks: React.FC<{ articles: Pick<Article, 'slug' | 'title'>[] }> = ({ articles }) => {
  if (!articles.length) return null;
  return (
    <Box component="section" sx={{ maxWidth: 840, mx: 'auto', my: 4 }}>
      <Typography variant="h5" component="h2" gutterBottom>
        このルアーを紹介している記事
      </Typography>
      <Box component="ul" sx={{ pl: 3 }}>
        {articles.slice(0, 5).map((a) => (
          <li key={a.slug}>
            <AppLink href={`/articles/${a.slug}/`}>{a.title}</AppLink>
          </li>
        ))}
      </Box>
    </Box>
  );
};
