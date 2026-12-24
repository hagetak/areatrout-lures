'use client';
import { useState, useMemo, useCallback, useDeferredValue } from 'react';
import {
  BodyMaterial,
  BuoyancyType,
  FieldType,
  HookType,
  LURE_TAGS,
  LureColorType,
  RetrieveStyle,
  LureCategory,
  LureTag,
  PriceRange,
  SwimRange,
  TargetFish,
} from '../../lib/types';
import type { BrandListItem, LureListItem } from '../../lib/listData';
import { getReleaseYearCounts, isReleaseYearFilterAvailable } from '../../lib/utils';
import {
  ALL_BODY_MATERIALS,
  ALL_BUOYANCIES,
  ALL_CATEGORIES,
  ALL_COLOR_TYPES,
  ALL_FIELD_TYPES,
  ALL_HOOK_TYPES,
  ALL_PRICE_RANGES,
  ALL_RETRIEVE_STYLES,
  ALL_SWIM_RANGES,
  ALL_TARGET_FISH,
  FIELD_TYPE_THRESHOLD,
  LENGTH_DEFAULT,
  WEIGHT_DEFAULT,
  NON_RAINBOW_FISH_THRESHOLD,
  isDetailedTargetFishAvailable,
  isFieldTypeAvailable,
  isOwnedFilterAvailable,
  filterAndSortLures,
  type FilteredLure,
  type LureSortOption,
} from '../../lib/lureFilter';
import { useTodayDate } from './useTodayDate';
import { findScenario } from '../../lib/scenarios';

export {
  ALL_BODY_MATERIALS,
  ALL_BUOYANCIES,
  ALL_CATEGORIES,
  ALL_FIELD_TYPES,
  ALL_HOOK_TYPES,
  ALL_PRICE_RANGES,
  ALL_SWIM_RANGES,
  ALL_TARGET_FISH,
  FIELD_TYPE_THRESHOLD,
  LENGTH_DEFAULT,
  WEIGHT_DEFAULT,
  NON_RAINBOW_FISH_THRESHOLD,
  isDetailedTargetFishAvailable,
  isFieldTypeAvailable,
  type FilteredLure,
  type LureSortOption,
};

const HARDCODED_TAGS: LureTag[] = [...LURE_TAGS];

export const useLureFilter = (allLures: LureListItem[], allBrands: BrandListItem[]) => {
  const ALL_BRANDS_DATA = useMemo(() => allBrands, [allBrands]);
  const today = useTodayDate();
  const releaseYearCounts = useMemo(() => getReleaseYearCounts(allLures), [allLures]);
  const isReleaseYearFilter = useMemo(() => isReleaseYearFilterAvailable(allLures), [allLures]);
  const isDetailedTargetFish = useMemo(
    () => isDetailedTargetFishAvailable(allLures),
    [allLures]
  );
  const isFieldType = useMemo(
    () => isFieldTypeAvailable(allLures),
    [allLures]
  );
  const isOwnedFilter = useMemo(() => isOwnedFilterAvailable(allLures), [allLures]);

  const [selectedBrands, setSelectedBrands] = useState<string[]>(() =>
    ALL_BRANDS_DATA.map((b) => b.id)
  );
  const [selectedBuoyancies, setSelectedBuoyancies] = useState<BuoyancyType[]>(ALL_BUOYANCIES);
  const [selectedMaterials, setSelectedMaterials] = useState<BodyMaterial[]>(ALL_BODY_MATERIALS);
  const [selectedCategories, setSelectedCategories] = useState<LureCategory[]>(ALL_CATEGORIES);
  const [selectedTargetFish, setSelectedTargetFish] = useState<TargetFish[]>([]);
  const [nonRainbowOnly, setNonRainbowOnly] = useState<boolean>(false);
  const [selectedFieldTypes, setSelectedFieldTypes] = useState<FieldType[]>([]);
  const [selectedSwimRanges, setSelectedSwimRanges] = useState<SwimRange[]>([]);
  const [selectedHookTypes, setSelectedHookTypes] = useState<HookType[]>([]);
  const [singleHookOnly, setSingleHookOnly] = useState<boolean>(false);
  const [barblessOnly, setBarblessOnly] = useState<boolean>(false);
  const [ownedOnly, setOwnedOnly] = useState<boolean>(false);
  const [selectedColorTypes, setSelectedColorTypes] = useState<LureColorType[]>([]);
  const [selectedRetrieveStyles, setSelectedRetrieveStyles] = useState<RetrieveStyle[]>([]);
  // 適用中のシチュエーションプリセット（表示用。条件を手で変えても残るが、リセットで消える）
  const [activeScenario, setActiveScenario] = useState<string | null>(null);
  const [selectedPriceRanges, setSelectedPriceRanges] = useState<PriceRange[]>(ALL_PRICE_RANGES);
  // Opt-in release year filter (exact year chips OR min/max year range)
  const [selectedReleaseYears, setSelectedReleaseYears] = useState<number[]>([]);
  const [minReleaseYear, setMinReleaseYearState] = useState<number | null>(null);
  const [maxReleaseYear, setMaxReleaseYearState] = useState<number | null>(null);
  // Opt-in tag quick filters (empty = all shown)
  const [selectedTags, setSelectedTags] = useState<LureTag[]>([]);
  const [lengthRange, setLengthRange] = useState(LENGTH_DEFAULT);
  const [weightRange, setWeightRange] = useState(WEIGHT_DEFAULT);
  const [sortBy, setSortBy] = useState<LureSortOption>('recommended');

  const deferredLength = useDeferredValue(lengthRange);
  const deferredWeight = useDeferredValue(weightRange);

  const brandIdToPriceRange = useMemo(() => {
    return new Map(allBrands.map((b) => [b.id, b.priceRange]));
  }, [allBrands]);

  const filteredLures = useMemo(
    () =>
      filterAndSortLures(allLures, brandIdToPriceRange, {
        selectedBrands,
        allBrandsCount: ALL_BRANDS_DATA.length,
        selectedBuoyancies,
        selectedMaterials,
        selectedCategories,
        selectedTargetFish,
        nonRainbowOnly,
        selectedFieldTypes,
        selectedSwimRanges,
        selectedHookTypes,
        singleHookOnly,
        barblessOnly,
        ownedOnly,
        selectedColorTypes,
        selectedRetrieveStyles,
        selectedPriceRanges,
        selectedReleaseYears,
        minReleaseYear,
        maxReleaseYear,
        selectedTags,
        lengthRange: deferredLength,
        weightRange: deferredWeight,
        sortBy,
        today,
      }),
    [
      allLures,
      brandIdToPriceRange,
      ALL_BRANDS_DATA.length,
      selectedBrands,
      selectedBuoyancies,
      selectedMaterials,
      selectedCategories,
      selectedTargetFish,
      nonRainbowOnly,
      selectedFieldTypes,
      selectedSwimRanges,
      selectedHookTypes,
      singleHookOnly,
      barblessOnly,
      ownedOnly,
      selectedColorTypes,
      selectedRetrieveStyles,
      selectedPriceRanges,
      selectedReleaseYears,
      minReleaseYear,
      maxReleaseYear,
      selectedTags,
      deferredLength,
      deferredWeight,
      sortBy,
      today,
    ]
  );

  const toggleReleaseYear = useCallback((year: number) => {
    setMinReleaseYearState(null);
    setMaxReleaseYearState(null);
    setSelectedReleaseYears((prev) =>
      prev.includes(year) ? prev.filter((y) => y !== year) : [...prev, year].sort((a, b) => b - a)
    );
  }, []);

  const setMinReleaseYear = useCallback((year: number | null) => {
    setSelectedReleaseYears([]);
    setMinReleaseYearState(year);
    setMaxReleaseYearState((prevMax) =>
      year !== null && prevMax !== null && prevMax < year ? year : prevMax
    );
  }, []);

  const setMaxReleaseYear = useCallback((year: number | null) => {
    setSelectedReleaseYears([]);
    setMaxReleaseYearState(year);
    setMinReleaseYearState((prevMin) =>
      year !== null && prevMin !== null && prevMin > year ? year : prevMin
    );
  }, []);

  const clearReleaseYearFilter = useCallback(() => {
    setSelectedReleaseYears([]);
    setMinReleaseYearState(null);
    setMaxReleaseYearState(null);
  }, []);

  const toggleTag = useCallback((tag: LureTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const clearTags = useCallback(() => {
    setSelectedTags([]);
  }, []);

  const handleLengthChange = useCallback((_: Event, newValue: number | number[]) => {
    if (Array.isArray(newValue)) {
      setLengthRange({ begin: newValue[0], end: newValue[1] });
    }
  }, []);

  const handleWeightChange = useCallback((_: Event, newValue: number | number[]) => {
    if (Array.isArray(newValue)) {
      setWeightRange({ begin: newValue[0], end: newValue[1] });
    }
  }, []);

  const resetAllFilters = useCallback(() => {
    setSelectedBrands(ALL_BRANDS_DATA.map((b) => b.id));
    setSelectedBuoyancies(ALL_BUOYANCIES);
    setSelectedMaterials(ALL_BODY_MATERIALS);
    setSelectedCategories(ALL_CATEGORIES);
    setSelectedTargetFish([]);
    setNonRainbowOnly(false);
    setSelectedFieldTypes([]);
    setSelectedSwimRanges([]);
    setSelectedHookTypes([]);
    setSingleHookOnly(false);
    setBarblessOnly(false);
    setOwnedOnly(false);
    setSelectedColorTypes([]);
    setSelectedRetrieveStyles([]);
    setActiveScenario(null);
    setSelectedPriceRanges(ALL_PRICE_RANGES);
    setSelectedReleaseYears([]);
    setMinReleaseYearState(null);
    setMaxReleaseYearState(null);
    setSelectedTags([]);
    setLengthRange(LENGTH_DEFAULT);
    setWeightRange(WEIGHT_DEFAULT);
    setSortBy('recommended');
  }, [ALL_BRANDS_DATA]);

  /** シチュエーションのプリセットを適用する（いったん全条件を既定に戻してから、種別・自重・泳層をセット）。同じものをもう一度押すと解除 */
  const applyScenario = useCallback(
    (id: string | null) => {
      const scenario = id && id !== activeScenario ? findScenario(id) : undefined;
      resetAllFilters();
      if (!scenario) return;
      if (scenario.categories) setSelectedCategories([...scenario.categories]);
      if (scenario.weightRange) setWeightRange(scenario.weightRange);
      if (scenario.swimRanges) setSelectedSwimRanges([...scenario.swimRanges]);
      if (scenario.retrieveStyles) setSelectedRetrieveStyles([...scenario.retrieveStyles]);
      setActiveScenario(scenario.id);
    },
    [activeScenario, resetAllFilters]
  );

  const constants = useMemo(
    () => ({
      ALL_BRANDS: ALL_BRANDS_DATA,
      ALL_BUOYANCIES,
      ALL_BODY_MATERIALS,
      ALL_CATEGORIES,
      ALL_TARGET_FISH,
      ALL_FIELD_TYPES,
      ALL_SWIM_RANGES,
      ALL_HOOK_TYPES,
      ALL_COLOR_TYPES,
      ALL_RETRIEVE_STYLES,
      ALL_PRICE_RANGES,
      ALL_RELEASE_YEARS: releaseYearCounts,
      /** 発売年のあるルアーが半分未満のあいだは false（発売年フィルターを出さない） */
      isReleaseYearFilterAvailable: isReleaseYearFilter,
      ALL_TAGS: HARDCODED_TAGS,
      LENGTH_MIN: LENGTH_DEFAULT.begin,
      LENGTH_MAX: LENGTH_DEFAULT.end,
      WEIGHT_MIN: WEIGHT_DEFAULT.begin,
      WEIGHT_MAX: WEIGHT_DEFAULT.end,
      NON_RAINBOW_FISH_THRESHOLD,
      isDetailedTargetFish,
      FIELD_TYPE_THRESHOLD,
      isFieldTypeAvailable: isFieldType,
      isFieldType,
      isOwnedFilterAvailable: isOwnedFilter,
    }),
    [ALL_BRANDS_DATA, releaseYearCounts, isReleaseYearFilter, isDetailedTargetFish, isFieldType, isOwnedFilter]
  );

  return {
    filteredLures,
    filters: {
      selectedBrands,
      selectedBuoyancies,
      selectedMaterials,
      selectedCategories,
      selectedTargetFish,
      nonRainbowOnly,
      selectedFieldTypes,
      selectedSwimRanges,
      selectedHookTypes,
      singleHookOnly,
      barblessOnly,
      ownedOnly,
      selectedColorTypes,
      selectedRetrieveStyles,
      activeScenario,
      selectedPriceRanges,
      selectedReleaseYears,
      minReleaseYear,
      maxReleaseYear,
      selectedTags,
      lengthRange,
      weightRange,
      sortBy,
      constants,
    },
    handlers: {
      setSelectedBrands,
      setSelectedBuoyancies,
      setSelectedMaterials,
      setSelectedCategories,
      setSelectedTargetFish,
      setNonRainbowOnly,
      setSelectedFieldTypes,
      setSelectedSwimRanges,
      setSelectedHookTypes,
      setSingleHookOnly,
      setBarblessOnly,
      setOwnedOnly,
      setSelectedColorTypes,
      setSelectedRetrieveStyles,
      applyScenario,
      setSelectedPriceRanges,
      toggleReleaseYear,
      setMinReleaseYear,
      setMaxReleaseYear,
      clearReleaseYearFilter,
      setSelectedTags,
      toggleTag,
      clearTags,
      handleLengthChange,
      handleWeightChange,
      setSortBy,
      resetAllFilters,
    },
  };
};
