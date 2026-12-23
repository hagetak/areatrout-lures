'use client';

import React, { useId, useState } from 'react';
import { Box, Link, Typography } from '@mui/material';
import type { Brand, PriceRange } from '../../lib/types';
import { mapPriceRangeToJapanese } from '../../lib/utils';

interface BrandVisualProps {
  brand: Brand;
  variant: 'card' | 'detail';
}

function getBrandAccent(priceRange: PriceRange): {
  primary: string;
  secondary: string;
  badgeBg: string;
  badgeText: string;
} {
  switch (priceRange) {
    case 'premium':
      return {
        primary: '#F59E0B',
        secondary: '#34D399',
        badgeBg: 'rgba(245, 158, 11, 0.22)',
        badgeText: '#FFD166',
      };
    case 'high':
      return {
        primary: '#34D399',
        secondary: '#38BDF8',
        badgeBg: 'rgba(52, 211, 153, 0.22)',
        badgeText: '#BFDBFE',
      };
    case 'mid':
      return {
        primary: '#38BDF8',
        secondary: '#34D399',
        badgeBg: 'rgba(56, 189, 248, 0.22)',
        badgeText: '#BAE6FD',
      };
    default:
      return {
        primary: '#94A3B8',
        secondary: '#34D399',
        badgeBg: 'rgba(148, 163, 184, 0.22)',
        badgeText: '#E2E8F0',
      };
  }
}

function getBrandMonogram(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'KL';
  const words = cleaned.split(/[\s\-_.]+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return cleaned.slice(0, 3).toUpperCase();
}

function isUsableBrandLogo(logo: string | undefined): boolean {
  if (!logo) return false;
  const trimmed = logo.trim();
  if (!trimmed) return false;
  if (trimmed.includes('placeholder.png')) return false;
  return true;
}

const BrandFallbackEmblem: React.FC<{ brand: Brand; variant: 'card' | 'detail' }> = ({
  brand,
  variant,
}) => {
  const uid = useId().replace(/:/g, '');
  const accent = getBrandAccent(brand.priceRange);
  const monogram = getBrandMonogram(brand.name);
  const priceLabel = mapPriceRangeToJapanese(brand.priceRange);
  const countryCode = (brand.country || '').toUpperCase();

  const gradId = `brand-grad-${uid}`;
  const gridId = `brand-grid-${uid}`;
  const ringId = `brand-ring-${uid}`;

  if (variant === 'detail') {
    return (
      <Box
        sx={{
          width: 128,
          height: 128,
          mx: 'auto',
          borderRadius: 3,
          overflow: 'hidden',
          border: '1px solid rgba(29, 78, 137, 0.22)',
          bgcolor: '#0E1B33',
          boxShadow: '0 8px 20px rgba(14, 27, 51, 0.18)',
        }}
        role="img"
        aria-label={`${brand.name} メーカーエンブレム`}
      >
        <svg viewBox="0 0 160 160" width="100%" height="100%" style={{ display: 'block' }}>
          <defs>
            <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
              <path
                d="M 16 0 L 0 0 0 16"
                fill="none"
                stroke="rgba(191, 219, 254, 0.06)"
                strokeWidth="1"
              />
            </pattern>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={accent.primary} stopOpacity="0.2" />
              <stop offset="100%" stopColor={accent.secondary} stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={accent.primary} stopOpacity="0.92" />
              <stop offset="100%" stopColor={accent.secondary} stopOpacity="0.55" />
            </linearGradient>
          </defs>

          <rect width="160" height="160" fill="#0E1B33" />
          <rect width="160" height="160" fill={`url(#${gridId})`} />
          <rect width="160" height="160" fill={`url(#${gradId})`} />

          {/* Stream wave decoration */}
          <path
            d="M 0 122 Q 40 112 80 122 T 160 122"
            fill="none"
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth="1.2"
          />

          <circle
            cx="80"
            cy="72"
            r="44"
            fill="rgba(10, 20, 40, 0.72)"
            stroke={`url(#${ringId})`}
            strokeWidth="2"
          />
          <circle
            cx="80"
            cy="72"
            r="37"
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          <text
            x="80"
            y="82"
            textAnchor="middle"
            fill="#F1F5FC"
            fontSize={monogram.length >= 3 ? '24' : '32'}
            fontWeight="800"
            letterSpacing="1.6"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          >
            {monogram}
          </text>

          <text
            x="80"
            y="142"
            textAnchor="middle"
            fill={accent.badgeText}
            fontSize="10.5"
            fontWeight="700"
            letterSpacing="1.4"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            {countryCode ? `${countryCode} · ${priceLabel}` : priceLabel}
          </text>
        </svg>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        height: 140,
        bgcolor: '#0E1B33',
        borderBottom: '1px solid rgba(29, 78, 137, 0.14)',
        overflow: 'hidden',
      }}
      role="img"
      aria-label={`${brand.name} メーカーエンブレム`}
    >
      <svg
        viewBox="0 0 320 140"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid slice"
        style={{ display: 'block' }}
      >
        <defs>
          <pattern id={gridId} width="18" height="18" patternUnits="userSpaceOnUse">
            <path
              d="M 18 0 L 0 0 0 18"
              fill="none"
              stroke="rgba(191, 219, 254, 0.05)"
              strokeWidth="1"
            />
          </pattern>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accent.primary} stopOpacity="0.18" />
            <stop offset="100%" stopColor={accent.secondary} stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id={ringId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accent.primary} stopOpacity="0.9" />
            <stop offset="100%" stopColor={accent.secondary} stopOpacity="0.5" />
          </linearGradient>
        </defs>

        <rect width="320" height="140" fill="#0E1B33" />
        <rect width="320" height="140" fill={`url(#${gridId})`} />
        <rect width="320" height="140" fill={`url(#${gradId})`} />

        <path
          d="M 0 98 Q 80 86 160 98 T 320 98"
          fill="none"
          stroke="rgba(56, 189, 248, 0.14)"
          strokeWidth="1.4"
        />

        {countryCode && (
          <g transform="translate(18, 16)">
            <rect width="36" height="18" rx="9" fill="rgba(255,255,255,0.1)" />
            <text
              x="18"
              y="12.5"
              textAnchor="middle"
              fill="#DBEAFE"
              fontSize="9.5"
              fontWeight="700"
              letterSpacing="0.8"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {countryCode}
            </text>
          </g>
        )}

        <g transform="translate(232, 16)">
          <rect width="70" height="18" rx="9" fill={accent.badgeBg} />
          <text
            x="35"
            y="12.5"
            textAnchor="middle"
            fill={accent.badgeText}
            fontSize="9.5"
            fontWeight="700"
            fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
          >
            {priceLabel}
          </text>
        </g>

        <circle
          cx="160"
          cy="62"
          r="30"
          fill="rgba(10, 20, 40, 0.76)"
          stroke={`url(#${ringId})`}
          strokeWidth="2"
        />
        <circle
          cx="160"
          cy="62"
          r="24"
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
          strokeDasharray="2.5 2.5"
        />
        <text
          x="160"
          y="70"
          textAnchor="middle"
          fill="#F1F5FC"
          fontSize={monogram.length >= 3 ? '17' : '22'}
          fontWeight="800"
          letterSpacing="1.2"
          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        >
          {monogram}
        </text>

        <text
          x="160"
          y="116"
          textAnchor="middle"
          fill="rgba(238, 244, 255, 0.9)"
          fontSize="12"
          fontWeight="700"
          letterSpacing="2"
          fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        >
          {brand.name.toUpperCase()}
        </text>
      </svg>
    </Box>
  );
};

export const BrandVisual: React.FC<BrandVisualProps> = ({ brand, variant }) => {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const logoSrc = brand.logo ?? null;
  const imgFailed = Boolean(logoSrc && failedLogo === logoSrc);

  const canShowImage = isUsableBrandLogo(brand.logo) && !imgFailed;

  if (!canShowImage) {
    return <BrandFallbackEmblem brand={brand} variant={variant} />;
  }

  if (variant === 'detail') {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <Box
          sx={{
            width: 128,
            height: 128,
            borderRadius: 3,
            bgcolor: '#FFFFFF',
            border: '1px solid',
            borderColor: 'divider',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            p: 2,
            boxShadow: '0 4px 16px rgba(14, 27, 51, 0.08)',
          }}
        >
          <Box
            component="img"
            src={brand.logo}
            alt={`${brand.name} logo`}
            onError={() => setFailedLogo(logoSrc)}
            sx={{
              maxWidth: '100%',
              maxHeight: '100%',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        </Box>
        {brand.logoSourceUrl && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ mt: 1, fontSize: '0.7rem', opacity: 0.85 }}
          >
            ロゴ出典:{' '}
            <Link
              href={brand.logoSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              color="inherit"
              underline="hover"
            >
              公式サイト
            </Link>
          </Typography>
        )}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        height: 140,
        bgcolor: '#F4F6FB',
        borderBottom: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 2,
      }}
    >
      <Box
        sx={{
          width: '100%',
          height: '100%',
          maxWidth: 220,
          borderRadius: 2,
          bgcolor: '#FFFFFF',
          border: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 1.5,
        }}
      >
        <Box
          component="img"
          src={brand.logo}
          alt={`${brand.name} logo`}
          onError={() => setFailedLogo(logoSrc)}
          sx={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </Box>
    </Box>
  );
};
