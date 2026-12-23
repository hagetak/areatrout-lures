import React from 'react';
import type { Metadata } from 'next';
import { Container, Box, Typography, Paper } from '@mui/material';
import { Breadcrumbs } from '@/src/components/Breadcrumbs';
import { ContactForm } from '@/src/components/ContactForm';
import { SITE_NAME } from '@/lib/utils';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: `お問い合わせ | ${SITE_NAME}`,
  description: `${SITE_NAME}へのお問い合わせページです。掲載スペックの修正依頼、未登録のエリアトラウトルアー・メーカーの掲載リクエスト、権利表記に関するご連絡などを受け付けています。`,
  path: '/contact/',
});

export default function ContactPage() {
  return (
    <Container maxWidth="md">
      <Breadcrumbs items={[{ label: 'お問い合わせ', href: '/contact/' }]} />
      <Box sx={{ my: 4 }}>
        <Typography variant="h3" component="h1" gutterBottom>
          お問い合わせ
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4, lineHeight: 1.8 }}>
          掲載されているエリアトラウトルアーのスペック誤り・仕様変更のご報告、未掲載ルアーやメーカーの追加リクエスト、その他当サイトに関するご連絡は下記よりお寄せください。
        </Typography>

        <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 2 }}>
          <ContactForm />
        </Paper>
      </Box>
    </Container>
  );
}
