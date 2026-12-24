'use client';
import React from 'react';
import Link from 'next/link';
import { Box, Typography, Button, Paper, Chip, Stack } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ExploreOutlinedIcon from '@mui/icons-material/ExploreOutlined';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';

const HERO_PILLARS = [
  'スプーン・クランク・ミノー・バイブを横断比較',
  'ミノーイングでイロモノ狙いも',
  '自重0.1g刻みで探せる',
];

export const HeroSection: React.FC = () => {
  const scrollToComparisonTool = () => {
    document.getElementById('comparison-tool')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        position: 'relative',
        overflow: 'hidden',
        textAlign: 'center',
        my: { xs: 2, md: 4 },
        px: { xs: 2.5, sm: 5 },
        py: { xs: 4.5, md: 6.5 },
        borderRadius: 3,
        background:
          'linear-gradient(135deg, #0E2240 0%, #174A80 52%, #1B6A8F 100%)',
        color: '#FFFFFF',
        border: 'none',
        boxShadow: '0 12px 32px rgba(14, 34, 64, 0.22)',
      }}
    >
      {/* Pond ripples + spoon illustration backdrop */}
      <Box
        component="img"
        src="/art/site/hero-area.webp"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: { xs: '62% 58%', md: 'center 58%' },
          pointerEvents: 'none',
          opacity: 0.72,
        }}
      />
      {/* Dark navy legibility scrim */}
      <Box
        aria-hidden="true"
        sx={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'linear-gradient(125deg, rgba(10, 22, 44, 0.80) 0%, rgba(16, 38, 72, 0.66) 52%, rgba(14, 42, 70, 0.56) 100%)',
        }}
      />

      <Box sx={{ position: 'relative', zIndex: 1 }}>
        <Chip
          label="エリアトラウト（管理釣り場）専門"
          size="small"
          sx={{
            mb: 2.25,
            bgcolor: 'rgba(255, 255, 255, 0.13)',
            color: '#DBEAFE',
            fontWeight: 600,
            letterSpacing: '0.02em',
            border: '1px solid rgba(191, 219, 254, 0.28)',
          }}
        />

        <Typography
          variant="h1"
          component="h1"
          sx={{
            color: '#FFFFFF',
            fontWeight: 800,
            lineHeight: 1.28,
            letterSpacing: '0.01em',
            fontSize: { xs: '1.75rem', sm: '2.35rem', md: '2.7rem' },
            mb: 2,
          }}
        >
          今日の
          <Box
            component="span"
            sx={{
              color: '#FFD166',
              px: 0.25,
            }}
          >
            「当たりルアー」
          </Box>
          が見つかる。
        </Typography>

        <Typography
          variant="body1"
          sx={{
            mb: 3.5,
            maxWidth: 660,
            mx: 'auto',
            color: 'rgba(238, 244, 255, 0.92)',
            fontSize: { xs: '0.94rem', sm: '1.02rem' },
            lineHeight: 1.8,
          }}
        >
          自重(g)・全長(mm)・浮力(F/SS/S)・泳層・フック仕様・メーカーから横断比較。
          放流直後のスプーンから、イロモノを狙うミノーイングまで。ローテーションの次の1本をスペックと特性から探せるエリアトラウトルアー図鑑です。
        </Typography>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ justifyContent: 'center', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 1.5 }}
        >
          <Button
            component={Link}
            href="/diagnosis/"
            variant="contained"
            size="large"
            startIcon={<AutoAwesomeIcon />}
            sx={{
              bgcolor: '#FFD166',
              color: '#0E2240',
              px: { xs: 2.5, sm: 3 },
              py: 1.2,
              fontWeight: 700,
              boxShadow: '0 6px 18px rgba(0, 0, 0, 0.18)',
              '&:hover': {
                bgcolor: '#FFE082',
              },
            }}
          >
            4問で選ぶ今日の1本
          </Button>
          <Button
            variant="contained"
            size="large"
            onClick={scrollToComparisonTool}
            startIcon={<SearchIcon />}
            sx={{
              bgcolor: '#FFFFFF',
              color: '#14365F',
              px: { xs: 2.5, sm: 3 },
              py: 1.2,
              fontWeight: 700,
              boxShadow: '0 6px 18px rgba(0, 0, 0, 0.18)',
              '&:hover': {
                bgcolor: '#EEF4FF',
              },
            }}
          >
            次の1本を条件で探す
          </Button>
          <Button
            component={Link}
            href="/brands/"
            variant="outlined"
            size="large"
            startIcon={<ExploreOutlinedIcon />}
            sx={{
              color: '#EEF4FF',
              borderColor: 'rgba(238, 244, 255, 0.45)',
              px: { xs: 2.5, sm: 2.8 },
              py: 1.2,
              fontWeight: 600,
              '&:hover': {
                borderColor: '#FFFFFF',
                bgcolor: 'rgba(255, 255, 255, 0.1)',
              },
            }}
          >
            メーカーから探す
          </Button>
        </Stack>

        <Box
          sx={{
            display: 'flex',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          {HERO_PILLARS.map((label) => (
            <Typography
              key={label}
              variant="caption"
              sx={{
                px: 1.4,
                py: 0.45,
                borderRadius: 99,
                bgcolor: 'rgba(255, 255, 255, 0.09)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                color: '#DBEAFE',
                fontWeight: 600,
              }}
            >
              {label}
            </Typography>
          ))}
        </Box>
      </Box>
    </Paper>
  );
};
