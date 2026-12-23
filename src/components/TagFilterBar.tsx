'use client';

import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { LureTag } from '../../lib/types';
import { TagBadge } from './TagBadge';

interface TagFilterBarProps {
  allTags: readonly LureTag[];
  selectedTags: LureTag[];
  onToggleTag: (tag: LureTag) => void;
  onClearTags: () => void;
}

export const TagFilterBar: React.FC<TagFilterBarProps> = React.memo(
  ({ allTags, selectedTags, onToggleTag, onClearTags }) => {
    const selectedSet = new Set(selectedTags);

    return (
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 1,
          px: 2,
          py: 1.5,
          mb: 2,
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mr: 0.5 }}>
          <LocalOfferOutlinedIcon sx={{ fontSize: 16, color: 'primary.main' }} />
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
          >
            特徴タグ
          </Typography>
        </Box>

        {allTags.map((tag) => (
          <TagBadge
            key={tag}
            tag={tag}
            size="medium"
            active={selectedSet.has(tag)}
            onClick={() => onToggleTag(tag)}
          />
        ))}

        {selectedTags.length > 0 && (
          <Button
            size="small"
            color="inherit"
            onClick={onClearTags}
            startIcon={<CloseIcon sx={{ fontSize: 14 }} />}
            sx={{
              ml: 'auto',
              fontSize: '0.75rem',
              color: 'text.secondary',
              minWidth: 'auto',
              px: 1,
              py: 0.25,
              '&:hover': { color: 'text.primary' },
            }}
          >
            クリア
          </Button>
        )}
      </Box>
    );
  }
);

TagFilterBar.displayName = 'TagFilterBar';
