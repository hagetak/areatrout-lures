'use client';
import React, { Suspense, useState, useEffect, useMemo, useRef, useCallback, useId } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Box,
  Typography,
  Grid,
  Pagination,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  type SelectChangeEvent,
} from '@mui/material';
import { LureTag } from '../../lib/types';
import type { BrandListItem, LureListItem } from '../../lib/listData';
import {
  DEFAULT_ITEMS_PER_PAGE,
  ITEMS_PER_PAGE_OPTIONS,
  getLureListSignature,
  isValidItemsPerPage,
  paginateItems,
  readPaginationFromSearchParams,
  updateBrowserPaginationUrl,
  type ItemsPerPageOption,
} from '../../lib/pagination';
import { LureCard } from './LureCard';
import { FilteredLure } from '../hooks/useLureFilter';

export type LureListProps = {
  lures: (LureListItem | FilteredLure)[];
  brands: BrandListItem[];
  itemsPerPage?: ItemsPerPageOption;
  selectedTags?: LureTag[];
  onTagClick?: (tag: LureTag) => void;
  /**
   * true（既定）のとき URL クエリ（?page=2&perPage=50）と同期し、
   * 詳細ページからブラウザの戻るボタンで戻った際もページ番号・表示件数を復元する。
   */
  syncUrl?: boolean;
};

export type LureListViewProps = {
  lures: (LureListItem | FilteredLure)[];
  brands: BrandListItem[];
  page: number;
  perPage: ItemsPerPageOption;
  onPageChange: (nextPage: number) => void;
  onPerPageChange: (nextPerPage: ItemsPerPageOption) => void;
  selectedTags?: LureTag[];
  onTagClick?: (tag: LureTag) => void;
  listTopRef?: React.RefObject<HTMLDivElement | null>;
};

const NOOP = () => {};

export const LureListView: React.FC<LureListViewProps> = React.memo(
  ({
    lures,
    brands,
    page,
    perPage,
    onPageChange,
    onPerPageChange,
    selectedTags,
    onTagClick,
    listTopRef,
  }) => {
    const perPageControlId = useId();
    const perPageLabelId = `${perPageControlId}-label`;
    const perPageSelectId = `${perPageControlId}-select`;

    const brandMap = useMemo(() => {
      return new Map(brands.map((brand) => [brand.id, brand.name]));
    }, [brands]);

    const {
      items: displayedLures,
      page: currentPage,
      totalPages,
      totalItems,
      startCount,
      endCount,
    } = useMemo(() => paginateItems(lures, page, perPage), [lures, page, perPage]);

    const handlePaginationChange = useCallback(
      (_: React.ChangeEvent<unknown>, value: number) => {
        if (value === currentPage) return;
        onPageChange(value);
      },
      [currentPage, onPageChange]
    );

    const handlePerPageSelect = useCallback(
      (event: SelectChangeEvent<string>) => {
        const next = Number(event.target.value);
        if (!isValidItemsPerPage(next) || next === perPage) return;
        onPerPageChange(next);
      },
      [perPage, onPerPageChange]
    );

    if (totalItems === 0) {
      return (
        <Box
          sx={{
            textAlign: 'center',
            p: 5,
            bgcolor: 'background.paper',
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography variant="body1" color="text.secondary">
            条件に合うエリアルアーが見つかりませんでした。条件を緩めて再度お試しください。
          </Typography>
        </Box>
      );
    }

    return (
      <Box ref={listTopRef}>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1.5,
            mb: 1.5,
          }}
        >
          <Typography variant="body2" color="text.secondary">
            {totalItems}件中 {startCount}〜{endCount}件を表示
          </Typography>
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel id={perPageLabelId}>表示件数</InputLabel>
            <Select
              labelId={perPageLabelId}
              id={perPageSelectId}
              value={String(perPage)}
              label="表示件数"
              onChange={handlePerPageSelect}
            >
              {ITEMS_PER_PAGE_OPTIONS.map((option) => (
                <MenuItem key={option} value={String(option)}>
                  {option}件
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        <Grid container spacing={2}>
          {displayedLures.map((lure) => (
            <Grid key={lure.id} size={12}>
              {/* 50〜100件表示時でも画面外カードのレイアウト・描画を遅延し、ホバー影が切れない余白を確保 */}
              <Box
                sx={{
                  contentVisibility: 'auto',
                  containIntrinsicSize: 'auto 220px',
                  mx: -1.5,
                  px: 1.5,
                  my: -1,
                  py: 1,
                }}
              >
                <LureCard
                  lure={lure}
                  brandName={brandMap.get(lure.brandId) || lure.brandId}
                  matchedVariations={'matchedVariations' in lure ? lure.matchedVariations : undefined}
                  selectedTags={selectedTags}
                  onTagClick={onTagClick}
                />
              </Box>
            </Grid>
          ))}
        </Grid>

        {totalPages > 1 && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4, mb: 2 }}>
            <Pagination
              count={totalPages}
              page={currentPage}
              onChange={handlePaginationChange}
              color="primary"
              size="medium"
              showFirstButton
              showLastButton
            />
          </Box>
        )}
      </Box>
    );
  }
);

LureListView.displayName = 'LureListView';

type InternalLureListProps = Omit<LureListProps, 'syncUrl' | 'itemsPerPage'> & {
  defaultPerPage: ItemsPerPageOption;
};

const UrlSyncedLureList: React.FC<InternalLureListProps> = ({
  lures,
  brands,
  defaultPerPage,
  selectedTags,
  onTagClick,
}) => {
  const searchParams = useSearchParams();
  const listTopRef = useRef<HTMLDivElement>(null);

  const { page: urlPage, perPage } = useMemo(
    () => readPaginationFromSearchParams(searchParams, defaultPerPage),
    [searchParams, defaultPerPage]
  );

  const luresSignature = useMemo(() => getLureListSignature(lures), [lures]);
  const prevSignatureRef = useRef(luresSignature);

  useEffect(() => {
    if (prevSignatureRef.current === luresSignature) {
      return;
    }
    prevSignatureRef.current = luresSignature;
    if (urlPage !== 1) {
      updateBrowserPaginationUrl({ page: 1, perPage }, 'replace', defaultPerPage);
    }
  }, [luresSignature, urlPage, perPage, defaultPerPage]);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      updateBrowserPaginationUrl({ page: nextPage, perPage }, 'push', defaultPerPage);
      listTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    },
    [perPage, defaultPerPage]
  );

  const handlePerPageChange = useCallback(
    (nextPerPage: ItemsPerPageOption) => {
      updateBrowserPaginationUrl({ page: 1, perPage: nextPerPage }, 'push', defaultPerPage);
      listTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    },
    [defaultPerPage]
  );

  return (
    <LureListView
      lures={lures}
      brands={brands}
      page={urlPage}
      perPage={perPage}
      onPageChange={handlePageChange}
      onPerPageChange={handlePerPageChange}
      selectedTags={selectedTags}
      onTagClick={onTagClick}
      listTopRef={listTopRef}
    />
  );
};

const LocalStateLureList: React.FC<InternalLureListProps> = ({
  lures,
  brands,
  defaultPerPage,
  selectedTags,
  onTagClick,
}) => {
  const luresSignature = useMemo(() => getLureListSignature(lures), [lures]);
  const [pageState, setPageState] = useState(() => ({ signature: luresSignature, page: 1 }));
  const [perPage, setPerPage] = useState<ItemsPerPageOption>(defaultPerPage);
  const listTopRef = useRef<HTMLDivElement>(null);

  const currentPage = pageState.signature === luresSignature ? pageState.page : 1;

  const handlePageChange = useCallback(
    (nextPage: number) => {
      setPageState({ signature: luresSignature, page: nextPage });
      listTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    },
    [luresSignature]
  );

  const handlePerPageChange = useCallback(
    (nextPerPage: ItemsPerPageOption) => {
      setPerPage(nextPerPage);
      setPageState({ signature: luresSignature, page: 1 });
      listTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    },
    [luresSignature]
  );

  return (
    <LureListView
      lures={lures}
      brands={brands}
      page={currentPage}
      perPage={perPage}
      onPageChange={handlePageChange}
      onPerPageChange={handlePerPageChange}
      selectedTags={selectedTags}
      onTagClick={onTagClick}
      listTopRef={listTopRef}
    />
  );
};

export const LureList: React.FC<LureListProps> = React.memo(
  ({ lures, brands, itemsPerPage = DEFAULT_ITEMS_PER_PAGE, selectedTags, onTagClick, syncUrl = true }) => {
    const defaultPerPage: ItemsPerPageOption = isValidItemsPerPage(itemsPerPage)
      ? itemsPerPage
      : DEFAULT_ITEMS_PER_PAGE;

    if (!syncUrl) {
      return (
        <LocalStateLureList
          lures={lures}
          brands={brands}
          defaultPerPage={defaultPerPage}
          selectedTags={selectedTags}
          onTagClick={onTagClick}
        />
      );
    }

    return (
      <Suspense
        fallback={
          <LureListView
            lures={lures}
            brands={brands}
            page={1}
            perPage={defaultPerPage}
            onPageChange={NOOP}
            onPerPageChange={NOOP}
            selectedTags={selectedTags}
            onTagClick={onTagClick}
          />
        }
      >
        <UrlSyncedLureList
          lures={lures}
          brands={brands}
          defaultPerPage={defaultPerPage}
          selectedTags={selectedTags}
          onTagClick={onTagClick}
        />
      </Suspense>
    );
  }
);

LureList.displayName = 'LureList';
