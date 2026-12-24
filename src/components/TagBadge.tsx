'use client';

import React from 'react';
import { Chip } from '@mui/material';
import NewReleasesRoundedIcon from '@mui/icons-material/NewReleasesRounded';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import EmojiEventsRoundedIcon from '@mui/icons-material/EmojiEventsRounded';
import WaterDropRoundedIcon from '@mui/icons-material/WaterDropRounded';
import PsychologyAltRoundedIcon from '@mui/icons-material/PsychologyAltRounded';
import SlowMotionVideoRoundedIcon from '@mui/icons-material/SlowMotionVideoRounded';
import VerticalAlignBottomRoundedIcon from '@mui/icons-material/VerticalAlignBottomRounded';
import SetMealRoundedIcon from '@mui/icons-material/SetMealRounded';
import PhishingRoundedIcon from '@mui/icons-material/PhishingRounded';
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import ThumbUpAltRoundedIcon from '@mui/icons-material/ThumbUpAltRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';

interface TagVisualStyle {
  color: string;
  bgTint: string;
  bgActive: string;
  activeText: string;
  border: string;
  icon: React.ReactElement;
}

const TAG_STYLE_MAP: Record<string, TagVisualStyle> = {
  新作: {
    color: '#B91C1C',
    bgTint: '#FEE2E2',
    bgActive: '#DC2626',
    activeText: '#FFFFFF',
    border: '#F87171',
    icon: <NewReleasesRoundedIcon sx={{ fontSize: 15 }} />,
  },
  定番: {
    color: '#92400E',
    bgTint: '#FEF3C7',
    bgActive: '#B45309',
    activeText: '#FFFFFF',
    border: '#F59E0B',
    icon: <StarRoundedIcon sx={{ fontSize: 15 }} />,
  },
  トーナメント実績: {
    color: '#7C2D12',
    bgTint: '#FFEDD5',
    bgActive: '#C2410C',
    activeText: '#FFFFFF',
    border: '#FB923C',
    icon: <EmojiEventsRoundedIcon sx={{ fontSize: 14 }} />,
  },
  放流狙い: {
    color: '#075985',
    bgTint: '#E0F2FE',
    bgActive: '#0369A1',
    activeText: '#FFFFFF',
    border: '#38BDF8',
    icon: <WaterDropRoundedIcon sx={{ fontSize: 14 }} />,
  },
  スレ対策: {
    color: '#6D28D9',
    bgTint: '#EDE9FE',
    bgActive: '#7C3AED',
    activeText: '#FFFFFF',
    border: '#A78BFA',
    icon: <PsychologyAltRoundedIcon sx={{ fontSize: 14 }} />,
  },
  デッドスロー対応: {
    color: '#115E59',
    bgTint: '#CCFBF1',
    bgActive: '#0F766E',
    activeText: '#FFFFFF',
    border: '#2DD4BF',
    icon: <SlowMotionVideoRoundedIcon sx={{ fontSize: 14 }} />,
  },
  ボトム攻略: {
    color: '#57534E',
    bgTint: '#F5F5F4',
    bgActive: '#57534E',
    activeText: '#FFFFFF',
    border: '#A8A29E',
    icon: <VerticalAlignBottomRoundedIcon sx={{ fontSize: 14 }} />,
  },
  大物狙い: {
    color: '#1E3A8A',
    bgTint: '#DBEAFE',
    bgActive: '#1E40AF',
    activeText: '#FFFFFF',
    border: '#60A5FA',
    icon: <SetMealRoundedIcon sx={{ fontSize: 14 }} />,
  },
  シングルフック標準: {
    color: '#3F6212',
    bgTint: '#ECFCCB',
    bgActive: '#4D7C0F',
    activeText: '#FFFFFF',
    border: '#A3E635',
    icon: <PhishingRoundedIcon sx={{ fontSize: 14 }} />,
  },
  シングルバーブレス標準: {
    color: '#15803D',
    bgTint: '#DCFCE7',
    bgActive: '#16A34A',
    activeText: '#FFFFFF',
    border: '#86EFAC',
    icon: <PhishingRoundedIcon sx={{ fontSize: 14 }} />,
  },
  標準フック不明: {
    color: '#64748B',
    bgTint: '#F1F5F9',
    bgActive: '#475569',
    activeText: '#FFFFFF',
    border: '#CBD5E1',
    icon: <HelpOutlineRoundedIcon sx={{ fontSize: 14 }} />,
  },
  コスパ優秀: {
    color: '#166534',
    bgTint: '#DCFCE7',
    bgActive: '#15803D',
    activeText: '#FFFFFF',
    border: '#4ADE80',
    icon: <LocalOfferRoundedIcon sx={{ fontSize: 14 }} />,
  },
  初心者おすすめ: {
    color: '#9D174D',
    bgTint: '#FCE7F3',
    bgActive: '#BE185D',
    activeText: '#FFFFFF',
    border: '#F472B6',
    icon: <ThumbUpAltRoundedIcon sx={{ fontSize: 14 }} />,
  },
};

const DEFAULT_TAG_STYLE: TagVisualStyle = {
  color: '#334155',
  bgTint: '#F1F5F9',
  bgActive: '#334155',
  activeText: '#FFFFFF',
  border: '#CBD5E1',
  icon: <LocalOfferRoundedIcon sx={{ fontSize: 14 }} />,
};

export interface TagBadgeProps {
  tag: string;
  size?: 'compact' | 'medium';
  active?: boolean;
  onClick?: () => void;
}

export const TagBadge: React.FC<TagBadgeProps> = React.memo(
  ({ tag, size = 'compact', active = false, onClick }) => {
    const style = TAG_STYLE_MAP[tag] || DEFAULT_TAG_STYLE;
    const isInteractive = Boolean(onClick);
    const isMedium = size === 'medium';

    return (
      <Chip
        icon={style.icon}
        label={tag}
        size="small"
        clickable={isInteractive}
        onClick={onClick}
        aria-pressed={isInteractive ? active : undefined}
        sx={{
          height: isMedium ? 28 : 22,
          fontSize: isMedium ? '0.8rem' : '0.72rem',
          fontWeight: 600,
          letterSpacing: '0.01em',
          color: active ? style.activeText : style.color,
          bgcolor: active ? style.bgActive : style.bgTint,
          border: '1px solid',
          borderColor: active ? style.bgActive : style.border,
          transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
          '& .MuiChip-icon': {
            color: active ? style.activeText : style.color,
            ml: isMedium ? '8px' : '5px',
            mr: '-3px',
          },
          '& .MuiChip-label': {
            px: isMedium ? 1.25 : 0.85,
          },
          ...(isInteractive
            ? {
                cursor: 'pointer',
                '&:hover': {
                  bgcolor: style.bgActive,
                  color: style.activeText,
                  borderColor: style.bgActive,
                  '& .MuiChip-icon': {
                    color: style.activeText,
                  },
                },
              }
            : {}),
        }}
      />
    );
  }
);

TagBadge.displayName = 'TagBadge';
