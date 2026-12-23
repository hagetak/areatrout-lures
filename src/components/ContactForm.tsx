'use client';

import React from 'react';
import { Box, Button, Typography, Link as MuiLink, Alert } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import NextLink from 'next/link';
import { SITE_NAME } from '@/lib/utils';
import { toEmbeddableFormUrl } from '@/lib/contact';

const CONTACT_FORM = toEmbeddableFormUrl(process.env.NEXT_PUBLIC_CONTACT_FORM_URL);

export const ContactForm: React.FC = () => {
  if (!CONTACT_FORM) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Alert severity="info">
          お問い合わせフォームは現在準備中です。環境変数 <code>NEXT_PUBLIC_CONTACT_FORM_URL</code> に専用 Google フォームの URL を設定すると、ここに自動でフォームが表示されます。
        </Alert>
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>
          掲載データの修正リクエストや追加してほしいエリアトラウト用ルアーがある場合は、準備完了後にお気軽にお知らせください。なお、お問い合わせの際は
          <MuiLink component={NextLink} href="/privacy/">
            プライバシーポリシー
          </MuiLink>
          をご確認ください。
        </Typography>
      </Box>
    );
  }

  const { openUrl, embedUrl } = CONTACT_FORM;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>
        以下のフォームよりお問い合わせください。送信にあたっては、
        <MuiLink component={NextLink} href="/privacy/">
          プライバシーポリシー
        </MuiLink>
        に同意したものとみなします。
      </Typography>

      <Box>
        <Button
          variant="contained"
          color="primary"
          size="medium"
          href={openUrl}
          target="_blank"
          rel="noopener noreferrer"
          startIcon={<OpenInNewIcon />}
        >
          Googleフォームを別タブで開く
        </Button>
      </Box>

      <Box
        sx={{
          width: '100%',
          bgcolor: '#ffffff',
          borderRadius: 2,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Box
          component="iframe"
          src={embedUrl}
          title={`${SITE_NAME} お問い合わせフォーム`}
          sx={{
            display: 'block',
            width: '100%',
            height: { xs: 780, sm: 720 },
            border: 0,
          }}
        >
          読み込んでいます…
        </Box>
      </Box>
    </Box>
  );
};
