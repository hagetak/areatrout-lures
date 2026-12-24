'use client';
import React, { useMemo, useCallback, useState, useEffect } from 'react';
import {
  Box,
  Checkbox,
  Chip,
  FormControl,
  FormControlLabel,
  FormGroup,
  InputLabel,
  MenuItem,
  Select,
  Typography,
  Button,
  ButtonBase,
  Collapse,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Divider,
  Tooltip,
  Switch,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import { useLureFilter } from '../hooks/useLureFilter';
import { RangeSlider } from './RangeSlider';
import {
  BodyMaterial,
  BuoyancyType,
  FieldType,
  LureCategory,
  LureColorType,
  RetrieveStyle,
  PriceRange,
  SwimRange,
  TargetFish,
} from '../../lib/types';
import type { BrandListItem } from '../../lib/listData';
import { mapFieldTypeToJapanese } from '../../lib/labels';
import {
  groupReleaseYearsByDecade,
  mapBodyMaterialToJapanese,
  mapBuoyancyToJapanese,
  mapCategoryToJapanese,
  mapColorTypeToJapanese,
  mapPriceRangeToJapanese,
  mapRetrieveStyleToJapanese,
  mapSwimRangeToJapanese,
  mapTargetFishToJapanese,
} from '../../lib/utils';

type LureSearchFormProps = {
  filters: ReturnType<typeof useLureFilter>['filters'];
  handlers: ReturnType<typeof useLureFilter>['handlers'];
  hideSliders?: boolean;
};

interface MultiSelectFilterProps {
  items: readonly string[];
  selectedItems: string[];
  onSelectionChange: (newSelection: string[]) => void;
  itemMap?: Map<string, string>;
  brandDataMap?: Map<string, BrandListItem>;
  hideBulkButtons?: boolean;
}

const MultiSelectFilter: React.FC<MultiSelectFilterProps> = React.memo(
  ({ items, selectedItems, onSelectionChange, itemMap, brandDataMap, hideBulkButtons }) => {
    const selectedSet = useMemo(() => new Set(selectedItems), [selectedItems]);

    const handleToggle = useCallback(
      (item: string) => {
        const newSelection = selectedSet.has(item)
          ? selectedItems.filter((i) => i !== item)
          : [...selectedItems, item];
        onSelectionChange(newSelection);
      },
      [selectedSet, selectedItems, onSelectionChange]
    );

    const handleSelectAll = useCallback(() => {
      onSelectionChange(items.map(String));
    }, [items, onSelectionChange]);

    const handleClearAll = useCallback(() => {
      onSelectionChange([]);
    }, [onSelectionChange]);

    return (
      <FormControl component="fieldset" variant="standard" sx={{ mb: 0, width: '100%' }}>
        {!hideBulkButtons && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 0.5 }}>
            <Button onClick={handleSelectAll} size="small" sx={{ mr: 0.5, fontSize: '0.75rem' }}>
              全選択
            </Button>
            <Button onClick={handleClearAll} size="small" sx={{ fontSize: '0.75rem' }}>
              解除
            </Button>
          </Box>
        )}
        <FormGroup>
          {items.map((item) => (
            <FormControlLabel
              key={item}
              control={
                <Checkbox
                  checked={selectedSet.has(item)}
                  onChange={() => handleToggle(item)}
                  name={item}
                  size="small"
                />
              }
              label={
                brandDataMap ? (
                  <Tooltip
                    title={brandDataMap.get(item)?.description || ''}
                    placement="right"
                    arrow
                  >
                    <Typography variant="body2">
                      {itemMap ? itemMap.get(item) || item : item}
                    </Typography>
                  </Tooltip>
                ) : (
                  <Typography variant="body2">
                    {itemMap ? itemMap.get(item) || item : item}
                  </Typography>
                )
              }
            />
          ))}
        </FormGroup>
      </FormControl>
    );
  }
);

MultiSelectFilter.displayName = 'MultiSelectFilter';

export const LureSearchForm: React.FC<LureSearchFormProps> = React.memo(
  ({ filters, handlers, hideSliders }) => {
    const brandIdToNameMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_BRANDS.map((b) => [
            b.id,
            b.nameJa && b.nameJa !== b.name ? `${b.name} (${b.nameJa})` : b.name,
          ])
        ),
      [filters.constants.ALL_BRANDS]
    );
    const brandDataMap = useMemo(
      () => new Map(filters.constants.ALL_BRANDS.map((b) => [b.id, b])),
      [filters.constants.ALL_BRANDS]
    );
    const buoyancyMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_BUOYANCIES.map((b) => [b, mapBuoyancyToJapanese(b)])
        ),
      [filters.constants.ALL_BUOYANCIES]
    );
    const materialMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_BODY_MATERIALS.map((m) => [m, mapBodyMaterialToJapanese(m)])
        ),
      [filters.constants.ALL_BODY_MATERIALS]
    );
    const fishMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_TARGET_FISH.map((f) => [f, mapTargetFishToJapanese(f)])
        ),
      [filters.constants.ALL_TARGET_FISH]
    );
    const fieldTypeMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_FIELD_TYPES.map((f) => [f, mapFieldTypeToJapanese(f)])
        ),
      [filters.constants.ALL_FIELD_TYPES]
    );
    const scaleMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_SWIM_RANGES.map((s) => [s, mapSwimRangeToJapanese(s)])
        ),
      [filters.constants.ALL_SWIM_RANGES]
    );
    const categoryMap = useMemo(
      () =>
        new Map(filters.constants.ALL_CATEGORIES.map((c) => [c, mapCategoryToJapanese(c)])),
      [filters.constants.ALL_CATEGORIES]
    );
    const retrieveStyleMap = useMemo(
      () =>
        new Map(filters.constants.ALL_RETRIEVE_STYLES.map((r) => [r, mapRetrieveStyleToJapanese(r)])),
      [filters.constants.ALL_RETRIEVE_STYLES]
    );
    const colorTypeMap = useMemo(
      () =>
        new Map(filters.constants.ALL_COLOR_TYPES.map((c) => [c, mapColorTypeToJapanese(c)])),
      [filters.constants.ALL_COLOR_TYPES]
    );
    const priceRangeMap = useMemo(
      () =>
        new Map(
          filters.constants.ALL_PRICE_RANGES.map((pr) => [pr, mapPriceRangeToJapanese(pr)])
        ),
      [filters.constants.ALL_PRICE_RANGES]
    );

    const hasReleaseYearFilter =
      filters.selectedReleaseYears.length > 0 ||
      filters.minReleaseYear !== null ||
      filters.maxReleaseYear !== null;

    const releaseYearSummaryLabel = useMemo(() => {
      if (filters.selectedReleaseYears.length > 0) {
        return filters.selectedReleaseYears.map((y) => `${y}年`).join(', ');
      }
      if (filters.minReleaseYear !== null && filters.maxReleaseYear !== null) {
        return `${filters.minReleaseYear}〜${filters.maxReleaseYear}年`;
      }
      if (filters.minReleaseYear !== null) {
        return `${filters.minReleaseYear}年以降`;
      }
      if (filters.maxReleaseYear !== null) {
        return `${filters.maxReleaseYear}年以前`;
      }
      return '';
    }, [filters.selectedReleaseYears, filters.minReleaseYear, filters.maxReleaseYear]);

    const releaseYearDecades = useMemo(
      () => groupReleaseYearsByDecade(filters.constants.ALL_RELEASE_YEARS),
      [filters.constants.ALL_RELEASE_YEARS]
    );

    // 最初は最新の年代だけを開く
    const [expandedDecades, setExpandedDecades] = useState<string[]>(() =>
      releaseYearDecades.length > 0 ? [releaseYearDecades[0].id] : []
    );

    // 選択中の年がある年代は開いておく
    useEffect(() => {
      if (filters.selectedReleaseYears.length === 0) return;
      const ids = releaseYearDecades
        .filter((g) => g.years.some((y) => filters.selectedReleaseYears.includes(y.year)))
        .map((g) => g.id);
      setExpandedDecades((prev) => {
        const missing = ids.filter((id) => !prev.includes(id));
        return missing.length > 0 ? [...prev, ...missing] : prev;
      });
    }, [filters.selectedReleaseYears, releaseYearDecades]);

    const toggleDecade = useCallback((id: string) => {
      setExpandedDecades((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    }, []);
    const handleExpandAllDecades = useCallback(() => {
      setExpandedDecades(releaseYearDecades.map((g) => g.id));
    }, [releaseYearDecades]);
    const handleCollapseAllDecades = useCallback(() => setExpandedDecades([]), []);

    const accordionStyle = {
      mt: 1,
      bgcolor: 'transparent',
      boxShadow: 'none',
      '&:before': { display: 'none' },
      '&.Mui-expanded': { margin: '8px 0 0 0' },
    };

    const accordionDetailsStyle = { p: 0, pb: 1 };

    return (
      <Box>
        {!hideSliders && (
          <>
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
            <Divider sx={{ my: 1.5 }} />
          </>
        )}

        {/* ルアー種別フィルター (デフォルト展開) */}
        <Accordion defaultExpanded sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              ルアー種別（スプーン / クランク / ミノー / バイブ など）
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_CATEGORIES}
              selectedItems={filters.selectedCategories}
              onSelectionChange={(sel) => handlers.setSelectedCategories(sel as LureCategory[])}
              itemMap={categoryMap}
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* 浮力タイプフィルター (デフォルト展開) */}
        <Accordion defaultExpanded sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              浮力タイプ (F / SP / SS / S)
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_BUOYANCIES}
              selectedItems={filters.selectedBuoyancies}
              onSelectionChange={(sel) => handlers.setSelectedBuoyancies(sel as BuoyancyType[])}
              itemMap={buoyancyMap}
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* メーカーフィルター (デフォルト展開) */}
        <Accordion defaultExpanded sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              メーカー
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_BRANDS.map((b) => b.id)}
              selectedItems={filters.selectedBrands}
              onSelectionChange={handlers.setSelectedBrands}
              itemMap={brandIdToNameMap}
              brandDataMap={brandDataMap}
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* ボディ素材フィルター (デフォルト展開) */}
        <Accordion defaultExpanded sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              ボディ素材
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_BODY_MATERIALS}
              selectedItems={filters.selectedMaterials}
              onSelectionChange={(sel) => handlers.setSelectedMaterials(sel as BodyMaterial[])}
              itemMap={materialMap}
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* 発売年フィルター (デフォルト展開) */}
        {filters.constants.isReleaseYearFilterAvailable && filters.constants.ALL_RELEASE_YEARS.length > 0 && (
          <>
            <Accordion defaultExpanded sx={accordionStyle}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    pr: 1,
                    gap: 1,
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    発売年
                  </Typography>
                  {releaseYearSummaryLabel && (
                    <Typography
                      variant="caption"
                      color="primary.main"
                      sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                    >
                      {releaseYearSummaryLabel}
                    </Typography>
                  )}
                </Box>
              </AccordionSummary>
              <AccordionDetails sx={accordionDetailsStyle}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 0.5 }}>
                  {/* 期間指定 (開始年〜終了年) */}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <FormControl size="small" fullWidth>
                      <InputLabel id="release-year-min-label">開始年</InputLabel>
                      <Select
                        labelId="release-year-min-label"
                        value={filters.minReleaseYear === null ? '' : String(filters.minReleaseYear)}
                        label="開始年"
                        onChange={(e) => {
                          const raw = e.target.value;
                          handlers.setMinReleaseYear(raw === '' ? null : Number(raw));
                        }}
                      >
                        <MenuItem value="">指定なし</MenuItem>
                        {filters.constants.ALL_RELEASE_YEARS.map(({ year }) => (
                          <MenuItem key={year} value={String(year)}>
                            {year}年
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    <Typography variant="body2" color="text.secondary">
                      〜
                    </Typography>
                    <FormControl size="small" fullWidth>
                      <InputLabel id="release-year-max-label">終了年</InputLabel>
                      <Select
                        labelId="release-year-max-label"
                        value={filters.maxReleaseYear === null ? '' : String(filters.maxReleaseYear)}
                        label="終了年"
                        onChange={(e) => {
                          const raw = e.target.value;
                          handlers.setMaxReleaseYear(raw === '' ? null : Number(raw));
                        }}
                      >
                        <MenuItem value="">指定なし</MenuItem>
                        {filters.constants.ALL_RELEASE_YEARS.map(({ year }) => (
                          <MenuItem key={year} value={String(year)}>
                            {year}年
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Box>

                  {/* 年代別に折りたたんだ年チップ（1クリック複数選択） */}
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                        年代別に絞り込む
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <Button
                          size="small"
                          onClick={handleExpandAllDecades}
                          sx={{ fontSize: '0.7rem', py: 0.2, px: 0.75, minWidth: 'auto' }}
                        >
                          すべて展開
                        </Button>
                        <Button
                          size="small"
                          onClick={handleCollapseAllDecades}
                          sx={{ fontSize: '0.7rem', py: 0.2, px: 0.75, minWidth: 'auto' }}
                        >
                          すべて折りたたむ
                        </Button>
                      </Box>
                    </Box>

                    {releaseYearDecades.map((group) => {
                      const isExpanded = expandedDecades.includes(group.id);
                      const selectedInGroup = group.years.filter((y) =>
                        filters.selectedReleaseYears.includes(y.year)
                      ).length;
                      return (
                        <Box
                          key={group.id}
                          sx={{
                            border: '1px solid',
                            borderColor: isExpanded ? 'primary.light' : 'divider',
                            borderRadius: 1.5,
                            overflow: 'hidden',
                          }}
                        >
                          <ButtonBase
                            onClick={() => toggleDecade(group.id)}
                            aria-expanded={isExpanded}
                            aria-controls={`release-year-decade-${group.id}`}
                            sx={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              py: 0.75,
                              px: 1.25,
                              bgcolor: isExpanded ? 'action.selected' : 'action.hover',
                            }}
                          >
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                              <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                                {group.label}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                ({group.totalCount}件)
                              </Typography>
                              {selectedInGroup > 0 && (
                                <Chip
                                  label={`${selectedInGroup}年選択中`}
                                  size="small"
                                  color="primary"
                                  sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700 }}
                                />
                              )}
                            </Box>
                            <ExpandMoreIcon
                              fontSize="small"
                              sx={{
                                transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                                transition: 'transform 0.2s ease',
                                color: 'text.secondary',
                              }}
                            />
                          </ButtonBase>
                          <Collapse in={isExpanded} timeout="auto" unmountOnExit id={`release-year-decade-${group.id}`}>
                            <Box sx={{ p: 1, display: 'flex', flexWrap: 'wrap', gap: 0.75, bgcolor: 'background.paper' }}>
                              {group.years.map(({ year, count }) => {
                                const active = filters.selectedReleaseYears.includes(year);
                                return (
                                  <Chip
                                    key={year}
                                    label={`${year}年 (${count})`}
                                    size="small"
                                    clickable
                                    color={active ? 'primary' : 'default'}
                                    variant={active ? 'filled' : 'outlined'}
                                    aria-pressed={active}
                                    onClick={() => handlers.toggleReleaseYear(year)}
                                    sx={{ fontWeight: active ? 700 : 500 }}
                                  />
                                );
                              })}
                            </Box>
                          </Collapse>
                        </Box>
                      );
                    })}
                  </Box>

                  {hasReleaseYearFilter && (
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <Button
                        size="small"
                        onClick={handlers.clearReleaseYearFilter}
                        sx={{ fontSize: '0.75rem', minWidth: 'auto', px: 1 }}
                      >
                        発売年をクリア
                      </Button>
                    </Box>
                  )}
                </Box>
              </AccordionDetails>
            </Accordion>
            <Divider />
          </>
        )}

        {/* 対象魚フィルター（オプトイン） */}
        <Accordion defaultExpanded={false} sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                pr: 1,
                gap: 1,
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                対象魚（イロモノ＝ヤマメ・イワナ・ブラウン・タイガー）
              </Typography>
              {filters.nonRainbowOnly && !filters.constants.isDetailedTargetFish && (
                <Typography
                  variant="caption"
                  color="primary.main"
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                >
                  イロモノ対応のみ
                </Typography>
              )}
            </Box>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            {filters.constants.isDetailedTargetFish ? (
              <MultiSelectFilter
                items={filters.constants.ALL_TARGET_FISH}
                selectedItems={filters.selectedTargetFish}
                onSelectionChange={(sel) => handlers.setSelectedTargetFish(sel as TargetFish[])}
                itemMap={fishMap}
                hideBulkButtons
              />
            ) : (
              <Box sx={{ py: 0.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  ほとんどのルアーはニジマス向けです。ヤマメ・イワナ・ブラウンなどイロモノ対応が明記されたルアーを探せます。
                </Typography>
                <FormControlLabel
                  control={
                    <Switch
                      checked={filters.nonRainbowOnly}
                      onChange={(e) => handlers.setNonRainbowOnly(e.target.checked)}
                      size="small"
                      color="primary"
                    />
                  }
                  label={
                    <Typography variant="body2" sx={{ fontWeight: filters.nonRainbowOnly ? 700 : 400 }}>
                      イロモノ対応（ニジマス以外を明記）
                    </Typography>
                  }
                />
              </Box>
            )}
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* 釣り場タイプ（オプトイン、10件以上ある場合のみ表示） */}
        {filters.constants.isFieldTypeAvailable && (
          <>
            <Accordion defaultExpanded={false} sx={accordionStyle}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    pr: 1,
                    gap: 1,
                  }}
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    釣り場タイプ（ポンド／ストリーム）
                  </Typography>
                  {filters.selectedFieldTypes.length > 0 && (
                    <Typography
                      variant="caption"
                      color="primary.main"
                      sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                    >
                      {filters.selectedFieldTypes
                        .map((f) => fieldTypeMap.get(f) || f)
                        .join('・')}
                    </Typography>
                  )}
                </Box>
              </AccordionSummary>
              <AccordionDetails sx={accordionDetailsStyle}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  メーカーが明記している釣り場タイプ（止水ポンド／流水ストリーム）で絞り込めます。
                </Typography>
                <MultiSelectFilter
                  items={filters.constants.ALL_FIELD_TYPES}
                  selectedItems={filters.selectedFieldTypes}
                  onSelectionChange={(sel) => handlers.setSelectedFieldTypes(sel as FieldType[])}
                  itemMap={fieldTypeMap}
                  hideBulkButtons
                />
              </AccordionDetails>
            </Accordion>

            <Divider />
          </>
        )}

        {/* 泳層（オプトイン） */}
        <Accordion defaultExpanded={false} sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              得意な泳層（表層〜ボトム）
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_SWIM_RANGES}
              selectedItems={filters.selectedSwimRanges}
              onSelectionChange={(sel) => handlers.setSelectedSwimRanges(sel as SwimRange[])}
              itemMap={scaleMap}
              hideBulkButtons
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* 得意な操作（オプトイン） */}
        <Accordion defaultExpanded={false} sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              得意な操作（トゥイッチ・ストップ&ゴーなど）
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_RETRIEVE_STYLES}
              selectedItems={filters.selectedRetrieveStyles}
              onSelectionChange={(sel) => handlers.setSelectedRetrieveStyles(sel as RetrieveStyle[])}
              itemMap={retrieveStyleMap}
              hideBulkButtons
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* カラー系統（オプトイン） */}
        <Accordion defaultExpanded={false} sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              カラー系統（その系統の色があるルアー）
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
              ローテーション用に「グローのあるスプーン」などを探せます。系統は色名からの目安です。
            </Typography>
            <MultiSelectFilter
              items={filters.constants.ALL_COLOR_TYPES}
              selectedItems={filters.selectedColorTypes}
              onSelectionChange={(sel) => handlers.setSelectedColorTypes(sel as LureColorType[])}
              itemMap={colorTypeMap}
              hideBulkButtons
            />
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* フック仕様（オプトイン） */}
        <Accordion defaultExpanded={false} sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                pr: 1,
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                標準フック仕様（シングル・バーブレス）
              </Typography>
              {(filters.singleHookOnly || filters.barblessOnly) && (
                <Typography
                  variant="caption"
                  color="primary.main"
                  sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                >
                  {[
                    filters.singleHookOnly ? 'シングル標準' : null,
                    filters.barblessOnly ? 'バーブレス' : null,
                  ]
                    .filter(Boolean)
                    .join('・')}
                </Typography>
              )}
            </Box>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <Box sx={{ py: 0.5, display: 'flex', flexDirection: 'column', gap: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                管理釣り場のレギュレーションに合わせた標準フック仕様で絞り込めます。
              </Typography>
              <FormControlLabel
                control={
                  <Switch
                    checked={filters.singleHookOnly}
                    onChange={(e) => handlers.setSingleHookOnly(e.target.checked)}
                    size="small"
                    color="primary"
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: filters.singleHookOnly ? 700 : 400 }}>
                    シングル標準
                  </Typography>
                }
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={filters.barblessOnly}
                    onChange={(e) => handlers.setBarblessOnly(e.target.checked)}
                    size="small"
                    color="primary"
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: filters.barblessOnly ? 700 : 400 }}>
                    バーブレス（メーカー明記）
                  </Typography>
                }
              />
            </Box>
          </AccordionDetails>
        </Accordion>

        <Divider />

        {/* 管理人所持（data/owner.json に1件以上あるときだけ出す） */}
        {filters.constants.isOwnedFilterAvailable && (
          <>
            <Box sx={{ px: 2, py: 1.5 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={filters.ownedOnly}
                    onChange={(e) => handlers.setOwnedOnly(e.target.checked)}
                    size="small"
                    color="primary"
                  />
                }
                label={
                  <Typography variant="body2" sx={{ fontWeight: filters.ownedOnly ? 700 : 400 }}>
                    管理人所持のルアーだけ
                  </Typography>
                }
              />
            </Box>
            <Divider />
          </>
        )}

        {/* 価格帯フィルター */}
        <Accordion defaultExpanded={false} sx={accordionStyle}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              メーカー価格帯
            </Typography>
          </AccordionSummary>
          <AccordionDetails sx={accordionDetailsStyle}>
            <MultiSelectFilter
              items={filters.constants.ALL_PRICE_RANGES}
              selectedItems={filters.selectedPriceRanges}
              onSelectionChange={(sel) => handlers.setSelectedPriceRanges(sel as PriceRange[])}
              itemMap={priceRangeMap}
            />
          </AccordionDetails>
        </Accordion>

        <Box sx={{ mt: 2 }}>
          <Button
            fullWidth
            variant="outlined"
            size="small"
            startIcon={<RestartAltIcon />}
            onClick={handlers.resetAllFilters}
          >
            条件をリセット
          </Button>
        </Box>
      </Box>
    );
  }
);

LureSearchForm.displayName = 'LureSearchForm';
