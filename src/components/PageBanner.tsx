import React from 'react';
import { Box, Paper, Typography } from '@mui/material';

interface PageBannerProps {
  title: string;
  description: string;
  imageSrc: string;
  eyebrow?: string;
}

/**
 * 一覧・解説ページ上部のエリア（管理釣り場）の水面をイメージしたビジュアルバナー。
 * テキスト視認性を保つクール系ディープエメラルドのスクリムを重ねて控えめに演出する。
 */
export const PageBanner: React.FC<PageBannerProps> = ({
  title,
  description,
  imageSrc,
  eyebrow,
}) => {
  return (
    <Paper
      variant="outlined"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 3,
        mb: 4,
        px: { xs: 2.5, sm: 4 },
        py: { xs: 3, sm: 4 },
        bgcolor: '#0E2240',
        color: '#FFFFFF',
        border: 'none',
        boxShadow: '0 8px 24px rgba(14, 34, 64, 0.16)',
      }}
    >
      <Box
        component="img"
        src={imageSrc}
        alt=""
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center',
          pointerEvents: 'none',
          opacity: 0.62,
        }}
      />
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'linear-gradient(105deg, rgba(10, 22, 44, 0.84) 0%, rgba(16, 38, 72, 0.68) 58%, rgba(14, 42, 70, 0.48) 100%)',
        }}
      />
      <Box sx={{ position: 'relative', zIndex: 1, maxWidth: 760 }}>
        {eyebrow ? (
          <Typography
            variant="caption"
            component="p"
            sx={{
              display: 'inline-block',
              mb: 1,
              px: 1.5,
              py: 0.35,
              borderRadius: 99,
              bgcolor: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(191, 219, 254, 0.28)',
              color: '#DBEAFE',
              fontWeight: 600,
              letterSpacing: '0.03em',
            }}
          >
            {eyebrow}
          </Typography>
        ) : null}
        <Typography
          variant="h3"
          component="h1"
          sx={{
            color: '#FFFFFF',
            fontWeight: 800,
            mb: 1,
            textShadow: '0 2px 10px rgba(0, 0, 0, 0.35)',
          }}
        >
          {title}
        </Typography>
        <Typography
          variant="body1"
          sx={{
            color: 'rgba(238, 244, 255, 0.92)',
            lineHeight: 1.75,
          }}
        >
          {description}
        </Typography>
      </Box>
    </Paper>
  );
};
