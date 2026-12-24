'use client';

import React from 'react';
import { Box } from '@mui/material';
import { Lure } from '../../lib/types';
import { getEffectiveLureTags } from '../../lib/utils';
import { useTodayDate } from '../hooks/useTodayDate';
import { TagBadge } from './TagBadge';

interface LureTagListProps {
  lure: Pick<Lure, 'tags' | 'releaseDate' | 'releaseYear'> & {
    hookType?: Lure['hookType'];
    barbless?: boolean;
  };
  size?: 'compact' | 'medium';
}

export const LureTagList: React.FC<LureTagListProps> = ({ lure, size = 'medium' }) => {
  const today = useTodayDate();
  const effectiveTags = [...getEffectiveLureTags(lure, today)];

  if (lure.barbless && !effectiveTags.includes('シングルバーブレス標準')) {
    effectiveTags.push('シングルバーブレス標準');
  } else if (!lure.hookType && !effectiveTags.includes('標準フック不明')) {
    effectiveTags.push('標準フック不明');
  }

  if (effectiveTags.length === 0) {
    return null;
  }

  return (
    <Box sx={{ mb: 1.5, display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
      {effectiveTags.map((tag) => (
        <TagBadge key={tag} tag={tag} size={size} />
      ))}
    </Box>
  );
};
