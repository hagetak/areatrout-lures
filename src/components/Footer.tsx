'use client';

import React from 'react';
import { Box, Container, Typography, Link as MuiLink, Divider } from '@mui/material';
import NextLink from 'next/link';
import { SITE_NAME, SITE_TAGLINE } from '@/lib/utils';

const NAV_LINKS = [
  { label: 'TOP', href: '/' },
  { label: '釣行診断', href: '/diagnosis/' },
  { label: 'メーカー一覧', href: '/brands/' },
  { label: 'ルアー一覧', href: '/lures/' },
  { label: '記事一覧', href: '/articles/' },
  { label: 'このサイトについて', href: '/about/' },
  { label: 'プライバシーポリシー', href: '/privacy/' },
  { label: 'お問い合わせ', href: '/contact/' },
];

export const Footer: React.FC = () => {
  return (
    <Box
      component="footer"
      sx={{
        mt: 8,
        py: 4,
        bgcolor: 'background.paper',
        borderTop: 1,
        borderColor: 'divider',
      }}
    >
      <Container maxWidth="lg">
        <Box sx={{ textAlign: 'center', mb: 2.5 }}>
          <Typography
            variant="subtitle1"
            component="p"
            sx={{ fontWeight: 800, color: 'primary.main', mb: 0.25 }}
          >
            {SITE_NAME}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {SITE_TAGLINE}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: { xs: 2, sm: 3 },
            mb: 2.5,
          }}
        >
          {NAV_LINKS.map((item) => (
            <MuiLink
              key={item.href}
              component={NextLink}
              href={item.href}
              color="text.secondary"
              underline="hover"
              sx={{
                fontSize: '0.875rem',
                fontWeight: 500,
                '&:hover': { color: 'primary.main' },
              }}
            >
              {item.label}
            </MuiLink>
          ))}
        </Box>

        <Divider sx={{ my: 2 }} />

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', textAlign: 'center', mb: 1 }}
        >
          ※ Amazonのアソシエイトとして、{SITE_NAME}は適格販売により収入を得ています。
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', textAlign: 'center' }}
        >
          © {new Date().getFullYear()} {SITE_NAME} All rights reserved.
        </Typography>
      </Container>
    </Box>
  );
};
