'use client';

import React from 'react';
import { Box } from '@mui/material';
import { Lure } from '../../lib/types';
import { getEffectiveLureTags } from '../../lib/utils';
import { useTodayDate } from '../hooks/useTodayDate';
import { TagBadge } from './TagBadge';

interface LureTagListProps {
  lure: Pick<Lure, 'tags' | 'releaseDate' | 'releaseYear'>;
  size?: 'compact' | 'medium';
}

export const LureTagList: React.FC<LureTagListProps> = ({ lure, size = 'medium' }) => {
  const today = useTodayDate();
  const effectiveTags = getEffectiveLureTags(lure, today);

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
