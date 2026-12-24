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
  Button,
  type SelectChangeEvent,
} from '@mui/material';
import SearchOffIcon from '@mui/icons-material/SearchOff';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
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
  /** 0件のときに出す「絞り込み条件をリセット」ボタンの処理 */
  onResetFilters?: () => void;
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
  /** 0件のときに出す「絞り込み条件をリセット」ボタンの処理 */
  onResetFilters?: () => void;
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
    onResetFilters,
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
            p: { xs: 3, sm: 5 },
            bgcolor: 'background.paper',
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
          }}
        >
          <SearchOffIcon sx={{ fontSize: 44, color: 'text.secondary', mb: 1.5, opacity: 0.7 }} />
          <Typography variant="h6" component="p" sx={{ fontWeight: 700, mb: 1 }}>
            条件に合うエリアルアーが見つかりませんでした
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, maxWidth: 480, mx: 'auto' }}>
            条件が厳しすぎるかもしれません。次のように緩めてみてください。
          </Typography>
          <Box
            sx={{
              display: 'inline-block',
              textAlign: 'left',
              p: 2,
              mb: onResetFilters ? 2.5 : 0,
              borderRadius: 1.5,
              bgcolor: 'action.hover',
              maxWidth: 440,
              width: '100%',
              boxSizing: 'border-box',
            }}
          >
            <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: '0.8125rem', color: 'text.secondary', '& li': { mb: 0.5 } }}>
              <li>全長・自重のスライダーの範囲を広げる</li>
              <li>浮力やメーカーの選択を増やす（すべて選択に戻す）</li>
              <li>タグ（定番・新製品など）の絞り込みを外す</li>
            </Box>
          </Box>
          {onResetFilters && (
            <Box sx={{ mt: 1 }}>
              <Button variant="outlined" color="primary" size="small" startIcon={<RestartAltIcon />} onClick={onResetFilters}>
                絞り込み条件をリセット
              </Button>
            </Box>
          )}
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
  onResetFilters,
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
      onResetFilters={onResetFilters}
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
  onResetFilters,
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
      onResetFilters={onResetFilters}
      listTopRef={listTopRef}
    />
  );
};

export const LureList: React.FC<LureListProps> = React.memo(
  ({ lures, brands, itemsPerPage = DEFAULT_ITEMS_PER_PAGE, selectedTags, onTagClick, onResetFilters, syncUrl = true }) => {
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
          onResetFilters={onResetFilters}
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
          onResetFilters={onResetFilters}
        />
      </Suspense>
    );
  }
);

LureList.displayName = 'LureList';
