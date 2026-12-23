import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllBrands,
  getAllLures,
  getBrandBySlug,
  getBrandLureCount,
  getListedBrands,
  getLureBySlug,
  getLuresByBrandId,
  getSearchItems,
} from './data';
import {
  ACTION_TYPE_LABELS,
  BODY_MATERIAL_LABELS,
  BUOYANCY_LABELS,
  CATEGORY_LABELS,
  COLOR_TYPE_LABELS,
  HOOK_TYPE_LABELS,
  LIP_TYPE_LABELS,
  PRICE_RANGE_LABELS,
  RETRIEVE_STYLE_LABELS,
  SWIM_RANGE_LABELS,
  TARGET_FISH_LABELS,
  WEIGHT_SYSTEM_LABELS,
} from './labels';
import { parseReleaseDate } from './utils';

const KEBAB_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PUBLIC_DIR = path.join(process.cwd(), 'public');

describe('データ参照関数', () => {
  test('getBrandLureCount はメーカーのルアー件数を返す', () => {
    const lures = getAllLures();
    const brandId = lures[0].brandId;
    assert.equal(getBrandLureCount(brandId), lures.filter((l) => l.brandId === brandId).length);
    assert.equal(getBrandLureCount('__no-such-brand__'), 0);
  });

  test('getListedBrands はルアーが1件以上あるメーカーだけを返す', () => {
    const listed = getListedBrands();
    assert.ok(listed.length > 0);
    for (const brand of listed) assert.ok(getBrandLureCount(brand.id) > 0, brand.id);
    const listedIds = new Set(listed.map((b) => b.id));
    for (const brand of getAllBrands()) {
      if (!listedIds.has(brand.id)) assert.equal(getBrandLureCount(brand.id), 0, brand.id);
    }
  });

  test('検索候補にルアー0件のメーカーを含めない', () => {
    const listedIds = new Set(getListedBrands().map((b) => `brand-${b.id}`));
    for (const item of getSearchItems().filter((i) => i.type === 'brand')) {
      assert.ok(listedIds.has(item.id), item.id);
    }
  });

  test('getBrandBySlug / getLureBySlug / getLuresByBrandId が正しく取得・未存在時フォールバックする', () => {
    const firstBrand = getAllBrands()[0];
    assert.deepEqual(getBrandBySlug(firstBrand.slug), firstBrand);
    assert.equal(getBrandBySlug('__no-such-slug__'), undefined);

    const firstLure = getAllLures()[0];
    assert.deepEqual(getLureBySlug(firstLure.slug), firstLure);
    assert.equal(getLureBySlug('__no-such-slug__'), undefined);

    const byBrand = getLuresByBrandId(firstLure.brandId);
    assert.ok(byBrand.some((l) => l.id === firstLure.id));
    assert.deepEqual(getLuresByBrandId('__no-such-brand__'), []);
  });
});

describe('マスターデータ整合性（brands.json / lures.json）', () => {
  const brands = getAllBrands();
  const lures = getAllLures();
  const brandIds = new Set(brands.map((b) => b.id));

  test('全メーカーの id / slug・必須項目・enum 値・ローカルロゴファイルが正しい', () => {
    const seenIds = new Set<string>();
    const seenSlugs = new Set<string>();

    for (const b of brands) {
      assert.ok(b.id && KEBAB_SLUG_RE.test(b.id), `不正な brand.id: ${b.id}`);
      assert.equal(b.id, b.slug, `brand.id と slug が不一致: ${b.id} !== ${b.slug}`);
      assert.ok(!seenIds.has(b.id), `重複した brand.id: ${b.id}`);
      assert.ok(!seenSlugs.has(b.slug), `重複した brand.slug: ${b.slug}`);
      seenIds.add(b.id);
      seenSlugs.add(b.slug);

      assert.ok(b.name.trim().length > 0, `brand.name が空: ${b.id}`);
      assert.ok(b.country.trim().length > 0, `brand.country が空: ${b.id}`);
      assert.ok(Object.hasOwn(PRICE_RANGE_LABELS, b.priceRange), `不正な priceRange (${b.id}): ${b.priceRange}`);

      if (b.materials) {
        for (const m of b.materials) {
          assert.ok(Object.hasOwn(BODY_MATERIAL_LABELS, m), `不正な material (${b.id}): ${m}`);
        }
      }

      if (b.logo?.startsWith('/')) {
        const logoPath = path.join(PUBLIC_DIR, b.logo);
        assert.ok(fs.existsSync(logoPath), `ロゴ画像が存在しない (${b.id}): ${b.logo}`);
      }
    }
  });

  test('全ルアーの id / slug・brandId 参照・enum 値・バリエーション・発売日・画像ファイルが正しい', () => {
    const seenIds = new Set<string>();
    const seenSlugs = new Set<string>();

    for (const l of lures) {
      assert.ok(l.id && KEBAB_SLUG_RE.test(l.id), `不正な lure.id: ${l.id}`);
      assert.equal(l.id, l.slug, `lure.id と slug が不一致: ${l.id} !== ${l.slug}`);
      assert.ok(!seenIds.has(l.id), `重複した lure.id: ${l.id}`);
      assert.ok(!seenSlugs.has(l.slug), `重複した lure.slug: ${l.slug}`);
      seenIds.add(l.id);
      seenSlugs.add(l.slug);

      assert.ok(brandIds.has(l.brandId), `存在しない brandId (${l.id}): ${l.brandId}`);
      assert.ok(l.name.trim().length > 0, `lure.name が空: ${l.id}`);
      assert.ok(Object.hasOwn(CATEGORY_LABELS, l.category), `不正な category (${l.id}): ${l.category}`);
      assert.ok(Object.hasOwn(BUOYANCY_LABELS, l.buoyancy), `不正な buoyancy (${l.id}): ${l.buoyancy}`);
      assert.ok(
        Object.hasOwn(BODY_MATERIAL_LABELS, l.bodyMaterial),
        `不正な bodyMaterial (${l.id}): ${l.bodyMaterial}`
      );
      assert.ok(l.targetFish.length > 0, `targetFish が空: ${l.id}`);
      for (const f of l.targetFish) {
        assert.ok(Object.hasOwn(TARGET_FISH_LABELS, f), `不正な targetFish (${l.id}): ${f}`);
      }
      if (l.actionType) {
        for (const a of l.actionType) {
          assert.ok(Object.hasOwn(ACTION_TYPE_LABELS, a), `不正な actionType (${l.id}): ${a}`);
        }
      }
      if (l.lipType) {
        assert.ok(Object.hasOwn(LIP_TYPE_LABELS, l.lipType), `不正な lipType (${l.id}): ${l.lipType}`);
      }
      if (l.weightSystem) {
        assert.ok(
          Object.hasOwn(WEIGHT_SYSTEM_LABELS, l.weightSystem),
          `不正な weightSystem (${l.id}): ${l.weightSystem}`
        );
      }
      if (l.swimRange) {
        for (const s of l.swimRange) {
          assert.ok(Object.hasOwn(SWIM_RANGE_LABELS, s), `不正な swimRange (${l.id}): ${s}`);
        }
      }
      if (l.retrieveStyle) {
        for (const r of l.retrieveStyle) {
          assert.ok(Object.hasOwn(RETRIEVE_STYLE_LABELS, r), `不正な retrieveStyle (${l.id}): ${r}`);
        }
      }
      if (l.hookType) {
        assert.ok(Object.hasOwn(HOOK_TYPE_LABELS, l.hookType), `不正な hookType (${l.id}): ${l.hookType}`);
      }
      if (l.colors) {
        for (const c of l.colors) {
          assert.ok(c.name.trim().length > 0, `color.name が空: ${l.id}`);
          assert.ok(
            Object.hasOwn(COLOR_TYPE_LABELS, c.colorType),
            `不正な colorType (${l.id}): ${c.colorType}`
          );
        }
      }

      assert.ok(l.variations.length > 0, `variations が空: ${l.id}`);
      for (const v of l.variations) {
        assert.ok(v.name.trim().length > 0, `variation.name が空: ${l.id}`);
        // 全長はスプーンなどメーカー非公表のものがあるため任意。書く場合は正の数
        assert.ok(
          v.lengthMm === undefined || (typeof v.lengthMm === 'number' && Number.isFinite(v.lengthMm) && v.lengthMm > 0),
          `不正な lengthMm (${l.id} / ${v.name}): ${v.lengthMm}`
        );
        assert.ok(
          typeof v.weightG === 'number' && Number.isFinite(v.weightG) && v.weightG > 0,
          `不正な weightG (${l.id} / ${v.name}): ${v.weightG}`
        );
        if (v.buoyancy) {
          assert.ok(
            Object.hasOwn(BUOYANCY_LABELS, v.buoyancy),
            `不正な variation.buoyancy (${l.id} / ${v.name}): ${v.buoyancy}`
          );
        }
      }

      if (l.releaseDate) {
        const parsed = parseReleaseDate(l.releaseDate);
        assert.ok(parsed !== null, `不正な releaseDate (${l.id}): ${l.releaseDate}`);
        if (l.releaseYear !== undefined) {
          assert.equal(
            parsed.year,
            l.releaseYear,
            `releaseDate と releaseYear が不一致 (${l.id}): ${l.releaseDate} vs ${l.releaseYear}`
          );
        }
      }

      if (l.image?.startsWith('/')) {
        const imagePath = path.join(PUBLIC_DIR, l.image);
        assert.ok(fs.existsSync(imagePath), `ルアー画像が存在しない (${l.id}): ${l.image}`);
      }
    }
  });

  test('未解決の Vertex AI Grounding リダイレクト URL が JSON に残っていない', () => {
    for (const b of brands) {
      for (const ref of b.referenceSources || []) {
        assert.ok(
          !ref.url.includes('vertexaisearch.cloud.google.com'),
          `未解決のリダイレクト URL (${b.id}): ${ref.url}`
        );
      }
    }
    for (const l of lures) {
      for (const ref of l.referenceSources || []) {
        assert.ok(
          !ref.url.includes('vertexaisearch.cloud.google.com'),
          `未解決のリダイレクト URL (${l.id}): ${ref.url}`
        );
      }
    }
  });
});
