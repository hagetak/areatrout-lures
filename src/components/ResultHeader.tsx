'use client';
import React from 'react';
import { Box, Typography, FormControl, InputLabel, Select, MenuItem } from '@mui/material';
import type { LureSortOption } from '../hooks/useLureFilter';

type ResultHeaderProps = {
  count: number;
  sortBy: LureSortOption;
  onSortChange: (value: LureSortOption) => void;
};

export const ResultHeader: React.FC<ResultHeaderProps> = ({ count, sortBy, onSortChange }) => {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 1.5,
        px: 2,
        py: 1.5,
        bgcolor: 'background.paper',
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        mb: 2,
      }}
    >
      <Typography variant="h6" component="p" sx={{ fontWeight: 700, fontSize: '1.05rem' }}>
        <Box component="span" sx={{ color: 'primary.main', fontSize: '1.25rem', mr: 0.5 }}>
          {count}
        </Box>
        件のエリアルアーが見つかりました
      </Typography>
      <FormControl size="small" sx={{ minWidth: 190 }}>
        <InputLabel id="lure-sort-label">並び替え</InputLabel>
        <Select
          labelId="lure-sort-label"
          value={sortBy}
          label="並び替え"
          onChange={(e) => onSortChange(e.target.value as LureSortOption)}
        >
          <MenuItem value="recommended">おすすめ順</MenuItem>
          <MenuItem value="release-desc">発売が新しい順</MenuItem>
          <MenuItem value="length-asc">全長が短い順 (mm)</MenuItem>
          <MenuItem value="length-desc">全長が長い順 (mm)</MenuItem>
          <MenuItem value="weight-asc">自重が軽い順 (g)</MenuItem>
          <MenuItem value="weight-desc">自重が重い順 (g)</MenuItem>
          <MenuItem value="name-asc">名前順</MenuItem>
        </Select>
      </FormControl>
    </Box>
  );
};
