'use client';

import React, { useState } from 'react';
import {
  Grid,
  Typography,
  Paper,
  Box,
  Drawer,
  Button,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import { useLureFilter } from '@/src/hooks/useLureFilter';
import { LureSearchForm } from '@/src/components/LureSearchForm';
import { LureList } from '@/src/components/LureList';
import { ResultHeader } from '@/src/components/ResultHeader';
import { RangeSlider } from '@/src/components/RangeSlider';
import { TagFilterBar } from '@/src/components/TagFilterBar';
import { ScenarioBar } from '@/src/components/ScenarioBar';
import type { BrandListItem, LureListItem } from '@/lib/listData';

interface LureComparisonToolProps {
  lures: LureListItem[];
  brands: BrandListItem[];
}

export const LureComparisonTool: React.FC<LureComparisonToolProps> = ({ lures, brands }) => {
  const safeLures = lures || [];
  const safeBrands = brands || [];

  const { filteredLures, filters, handlers } = useLureFilter(safeLures, safeBrands);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const searchPanelContent = (
    <Box
      sx={{
        p: 2.5,
        height: '100%',
        overflowY: 'auto',
        bgcolor: 'background.paper',
        color: theme.palette.text.primary,
      }}
    >
      <Typography variant="h6" component="h2" sx={{ mb: 2, fontWeight: 700 }}>
        絞り込み条件
      </Typography>
      <LureSearchForm filters={filters} handlers={handlers} hideSliders={true} />
    </Box>
  );

  return (
    <Grid container spacing={{ xs: 2, md: 4 }}>
      {/* Desktop Sidebar */}
      {!isMobile && (
        <Grid size={{ xs: 12, md: 4 }}>
          <Paper
            variant="outlined"
            sx={{
              p: 2.5,
              borderRadius: 2.5,
              position: 'sticky',
              top: '20px',
              maxHeight: 'calc(100vh - 40px)',
              overflowY: 'auto',
            }}
          >
            <Typography variant="h6" component="h2" sx={{ mb: 2, fontWeight: 700 }}>
              絞り込み条件
            </Typography>
            <LureSearchForm filters={filters} handlers={handlers} />
          </Paper>
        </Grid>
      )}

      {/* Results Panel */}
      <Grid size={{ xs: 12, md: isMobile ? 12 : 8 }}>
        {isMobile && (
          <Box sx={{ mb: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
              <Typography variant="subtitle1" component="h3" sx={{ mb: 1.5, fontWeight: 700 }}>
                自重・全長で絞り込む
              </Typography>
              <RangeSlider
                title="全長 (mm)"
                value={filters.lengthRange}
                min={filters.constants.LENGTH_MIN}
                max={filters.constants.LENGTH_MAX}
                step={1}
                unit="mm"
                onChange={handlers.handleLengthChange}
              />
              <RangeSlider
                title="自重 (g)"
                value={filters.weightRange}
                min={filters.constants.WEIGHT_MIN}
                max={filters.constants.WEIGHT_MAX}
                step={0.1}
                unit="g"
                onChange={handlers.handleWeightChange}
              />
            </Paper>
            <Button variant="outlined" onClick={handleDrawerToggle} startIcon={<FilterListIcon />}>
              種別・浮力・メーカー・カラーで絞り込む
            </Button>
          </Box>
        )}

        <ScenarioBar activeScenario={filters.activeScenario} onApply={handlers.applyScenario} />

        <ResultHeader
          count={filteredLures.length}
          sortBy={filters.sortBy}
          onSortChange={handlers.setSortBy}
        />

        <TagFilterBar
          allTags={filters.constants.ALL_TAGS}
          selectedTags={filters.selectedTags}
          onToggleTag={handlers.toggleTag}
          onClearTags={handlers.clearTags}
        />

        <LureList
          lures={filteredLures}
          brands={safeBrands}
          selectedTags={filters.selectedTags}
          onTagClick={handlers.toggleTag}
          onResetFilters={handlers.resetAllFilters}
        />
      </Grid>

      {/* Mobile Drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={handleDrawerToggle}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: 'block', md: 'none' },
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: '84%',
            maxWidth: 320,
            bgcolor: 'background.paper',
          },
        }}
      >
        {searchPanelContent}
      </Drawer>
    </Grid>
  );
};
