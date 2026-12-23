import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_TYPE_LABELS,
  BODY_MATERIAL_LABELS,
  BODY_MATERIAL_SHORT_LABELS,
  BUOYANCY_LABELS,
  BUOYANCY_SHORT_CODES,
  CATEGORY_LABELS,
  COLOR_TYPE_DOT_HEX,
  COLOR_TYPE_LABELS,
  DEFAULT_COLOR_DOT_HEX,
  HOOK_TYPE_LABELS,
  LIP_TYPE_LABELS,
  PRICE_RANGE_LABELS,
  RETRIEVE_STYLE_LABELS,
  SWIM_RANGE_LABELS,
  TARGET_FISH_LABELS,
  WEIGHT_SYSTEM_LABELS,
  getColorDotHex,
  labelOf,
} from './labels';
import {
  mapActionTypeToJapanese,
  mapBodyMaterialToJapanese,
  mapBodyMaterialToShort,
  mapBuoyancyToJapanese,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
  mapColorTypeToJapanese,
  mapHookTypeToJapanese,
  mapLipTypeToJapanese,
  mapPriceRangeToJapanese,
  mapRetrieveStyleToJapanese,
  mapSwimRangeToJapanese,
  mapTargetFishToJapanese,
  mapWeightSystemToJapanese,
} from './utils';
import {
  ActionType,
  BodyMaterial,
  BuoyancyType,
  HookType,
  LipType,
  LureCategory,
  LureColorType,
  PriceRange,
  RetrieveStyle,
  SwimRange,
  TargetFish,
  WeightSystem,
} from './types';

const UNKNOWN_VALUE = 'unknown' as unknown;
const TO_STRING_KEY = 'toString' as unknown;
const VALUE_OF_KEY = 'valueOf' as unknown;
const CONSTRUCTOR_KEY = 'constructor' as unknown;

describe('labelOf helper', () => {
  const sampleTable = {
    apple: 'りんご',
    banana: 'バナナ',
  } as const satisfies Record<string, string>;

  test('テーブルに定義されたキーの値を取得できる', () => {
    assert.equal(labelOf(sampleTable, 'apple'), 'りんご');
    assert.equal(labelOf(sampleTable, 'banana'), 'バナナ');
  });

  test('未知の値が渡された場合は値をそのまま返す', () => {
    assert.equal(labelOf(sampleTable, UNKNOWN_VALUE as string), 'unknown');
  });

  test('Object.prototype のプロパティ名（toString など）が渡されても値をそのまま返す', () => {
    assert.equal(labelOf(sampleTable, TO_STRING_KEY as string), 'toString');
    assert.equal(labelOf(sampleTable, VALUE_OF_KEY as string), 'valueOf');
    assert.equal(labelOf(sampleTable, CONSTRUCTOR_KEY as string), 'constructor');
  });
});

describe('各テーブルの全キーと mapXxx 関数の結果の一致', () => {
  test('CATEGORY_LABELS と mapCategoryToJapanese', () => {
    for (const [key, value] of Object.entries(CATEGORY_LABELS)) {
      assert.equal(mapCategoryToJapanese(key as LureCategory), value);
    }
  });

  test('BUOYANCY_LABELS と mapBuoyancyToJapanese', () => {
    for (const [key, value] of Object.entries(BUOYANCY_LABELS)) {
      assert.equal(mapBuoyancyToJapanese(key as BuoyancyType), value);
    }
  });

  test('BUOYANCY_SHORT_CODES と mapBuoyancyToShortCode', () => {
    for (const [key, value] of Object.entries(BUOYANCY_SHORT_CODES)) {
      assert.equal(mapBuoyancyToShortCode(key as BuoyancyType), value);
    }
  });

  test('BODY_MATERIAL_LABELS と mapBodyMaterialToJapanese', () => {
    for (const [key, value] of Object.entries(BODY_MATERIAL_LABELS)) {
      assert.equal(mapBodyMaterialToJapanese(key as BodyMaterial), value);
    }
  });

  test('BODY_MATERIAL_SHORT_LABELS と mapBodyMaterialToShort', () => {
    for (const [key, value] of Object.entries(BODY_MATERIAL_SHORT_LABELS)) {
      assert.equal(mapBodyMaterialToShort(key as BodyMaterial), value);
    }
  });

  test('TARGET_FISH_LABELS と mapTargetFishToJapanese', () => {
    for (const [key, value] of Object.entries(TARGET_FISH_LABELS)) {
      assert.equal(mapTargetFishToJapanese(key as TargetFish), value);
    }
  });

  test('ACTION_TYPE_LABELS と mapActionTypeToJapanese', () => {
    for (const [key, value] of Object.entries(ACTION_TYPE_LABELS)) {
      assert.equal(mapActionTypeToJapanese(key as ActionType), value);
    }
  });

  test('LIP_TYPE_LABELS と mapLipTypeToJapanese', () => {
    for (const [key, value] of Object.entries(LIP_TYPE_LABELS)) {
      assert.equal(mapLipTypeToJapanese(key as LipType), value);
    }
  });

  test('WEIGHT_SYSTEM_LABELS と mapWeightSystemToJapanese', () => {
    for (const [key, value] of Object.entries(WEIGHT_SYSTEM_LABELS)) {
      assert.equal(mapWeightSystemToJapanese(key as WeightSystem), value);
    }
  });

  test('SWIM_RANGE_LABELS と mapSwimRangeToJapanese', () => {
    for (const [key, value] of Object.entries(SWIM_RANGE_LABELS)) {
      assert.equal(mapSwimRangeToJapanese(key as SwimRange), value);
    }
  });

  test('RETRIEVE_STYLE_LABELS と mapRetrieveStyleToJapanese', () => {
    for (const [key, value] of Object.entries(RETRIEVE_STYLE_LABELS)) {
      assert.equal(mapRetrieveStyleToJapanese(key as RetrieveStyle), value);
    }
  });

  test('HOOK_TYPE_LABELS と mapHookTypeToJapanese', () => {
    for (const [key, value] of Object.entries(HOOK_TYPE_LABELS)) {
      assert.equal(mapHookTypeToJapanese(key as HookType), value);
    }
  });

  test('COLOR_TYPE_LABELS と mapColorTypeToJapanese', () => {
    for (const [key, value] of Object.entries(COLOR_TYPE_LABELS)) {
      assert.equal(mapColorTypeToJapanese(key as LureColorType), value);
    }
  });

  test('PRICE_RANGE_LABELS と mapPriceRangeToJapanese', () => {
    for (const [key, value] of Object.entries(PRICE_RANGE_LABELS)) {
      assert.equal(mapPriceRangeToJapanese(key as PriceRange), value);
    }
  });

  test('COLOR_TYPE_DOT_HEX と getColorDotHex', () => {
    for (const [key, value] of Object.entries(COLOR_TYPE_DOT_HEX)) {
      assert.equal(getColorDotHex(key as LureColorType), value);
    }
  });
});

describe('未知の値のハンドリング', () => {
  test('各 mapXxx 関数は未知の値をそのまま返す', () => {
    assert.equal(mapCategoryToJapanese(UNKNOWN_VALUE as LureCategory), 'unknown');
    assert.equal(mapBuoyancyToJapanese(UNKNOWN_VALUE as BuoyancyType), 'unknown');
    assert.equal(mapBuoyancyToShortCode(UNKNOWN_VALUE as BuoyancyType), 'unknown');
    assert.equal(mapBodyMaterialToJapanese(UNKNOWN_VALUE as BodyMaterial), 'unknown');
    assert.equal(mapBodyMaterialToShort(UNKNOWN_VALUE as BodyMaterial), 'unknown');
    assert.equal(mapTargetFishToJapanese(UNKNOWN_VALUE as TargetFish), 'unknown');
    assert.equal(mapActionTypeToJapanese(UNKNOWN_VALUE as ActionType), 'unknown');
    assert.equal(mapLipTypeToJapanese(UNKNOWN_VALUE as LipType), 'unknown');
    assert.equal(mapWeightSystemToJapanese(UNKNOWN_VALUE as WeightSystem), 'unknown');
    assert.equal(mapSwimRangeToJapanese(UNKNOWN_VALUE as SwimRange), 'unknown');
    assert.equal(mapRetrieveStyleToJapanese(UNKNOWN_VALUE as RetrieveStyle), 'unknown');
    assert.equal(mapHookTypeToJapanese(UNKNOWN_VALUE as HookType), 'unknown');
    assert.equal(mapColorTypeToJapanese(UNKNOWN_VALUE as LureColorType), 'unknown');
    assert.equal(mapPriceRangeToJapanese(UNKNOWN_VALUE as PriceRange), 'unknown');
  });

  test('getColorDotHex は未知の値に対してデフォルト色を返す', () => {
    assert.equal(getColorDotHex(UNKNOWN_VALUE as LureColorType), DEFAULT_COLOR_DOT_HEX);
    assert.equal(getColorDotHex(UNKNOWN_VALUE as LureColorType), '#94A3B8');
  });
});

describe('プロトタイプ汚染の回避', () => {
  test('toString を渡しても各 mapXxx 関数は toString をそのまま返す', () => {
    assert.equal(mapCategoryToJapanese(TO_STRING_KEY as LureCategory), 'toString');
    assert.equal(mapBuoyancyToJapanese(TO_STRING_KEY as BuoyancyType), 'toString');
    assert.equal(mapBuoyancyToShortCode(TO_STRING_KEY as BuoyancyType), 'toString');
    assert.equal(mapBodyMaterialToJapanese(TO_STRING_KEY as BodyMaterial), 'toString');
    assert.equal(mapBodyMaterialToShort(TO_STRING_KEY as BodyMaterial), 'toString');
    assert.equal(mapTargetFishToJapanese(TO_STRING_KEY as TargetFish), 'toString');
    assert.equal(mapActionTypeToJapanese(TO_STRING_KEY as ActionType), 'toString');
    assert.equal(mapLipTypeToJapanese(TO_STRING_KEY as LipType), 'toString');
    assert.equal(mapWeightSystemToJapanese(TO_STRING_KEY as WeightSystem), 'toString');
    assert.equal(mapSwimRangeToJapanese(TO_STRING_KEY as SwimRange), 'toString');
    assert.equal(mapRetrieveStyleToJapanese(TO_STRING_KEY as RetrieveStyle), 'toString');
    assert.equal(mapHookTypeToJapanese(TO_STRING_KEY as HookType), 'toString');
    assert.equal(mapColorTypeToJapanese(TO_STRING_KEY as LureColorType), 'toString');
    assert.equal(mapPriceRangeToJapanese(TO_STRING_KEY as PriceRange), 'toString');
  });

  test('getColorDotHex に toString を渡してもデフォルト色を返す', () => {
    assert.equal(getColorDotHex(TO_STRING_KEY as LureColorType), DEFAULT_COLOR_DOT_HEX);
  });
});
