import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';
import {
  isImagePermissionGranted,
  loadImagePermissions,
  tryDownloadOfficialImage,
  type ImagePermissionsMap,
} from './batch_enrich_lures';

describe('image_permissions', () => {
  const fixturePath = path.resolve('data/image_permissions.json');

  it('data/image_permissions.json が存在し、正しい構造で読み込める', () => {
    assert.ok(fs.existsSync(fixturePath), 'data/image_permissions.json が存在すること');
    const perms = loadImagePermissions(fixturePath);
    assert.ok(perms && typeof perms === 'object');

    // $comment などの特殊キーは除外されていること
    assert.equal(perms['$comment'], undefined);

    // 代表的なメーカーの初期状態を検証（全メーカー未許可・unrequested であること）
    const requiredBrands = ['forest', 'valkein', 'daiwa', 'nories', 'smith', 'mukai'];
    for (const brandId of requiredBrands) {
      assert.ok(brandId in perms, `${brandId} が定義されていること`);
      assert.equal(perms[brandId].status, 'unrequested');
      assert.equal(perms[brandId].date, null);
      assert.equal(perms[brandId].conditions, null);
    }
  });

  it('存在しないファイルや破損したファイルを指定しても安全に空オブジェクトを返す', () => {
    const notFound = loadImagePermissions('non_existent_file.json');
    assert.deepEqual(notFound, {});
  });

  describe('isImagePermissionGranted', () => {
    const mockPermissions: ImagePermissionsMap = {
      forest: { status: 'allowed', date: '2026-12-24', conditions: '公式出典リンクを明記' },
      valkein: { status: 'pending', date: null, conditions: null },
      daiwa: { status: 'denied', date: '2026-12-20', conditions: null },
      nories: { status: 'unrequested', date: null, conditions: null },
    };

    it('status が allowed のメーカーのみ true を返す', () => {
      assert.equal(isImagePermissionGranted('forest', mockPermissions), true);
    });

    it('status が pending / denied / unrequested のメーカーは false を返す', () => {
      assert.equal(isImagePermissionGranted('valkein', mockPermissions), false);
      assert.equal(isImagePermissionGranted('daiwa', mockPermissions), false);
      assert.equal(isImagePermissionGranted('nories', mockPermissions), false);
    });

    it('未登録のメーカーIDや undefined の場合は false を返す', () => {
      assert.equal(isImagePermissionGranted('unknown-brand', mockPermissions), false);
      assert.equal(isImagePermissionGranted(undefined, mockPermissions), false);
      assert.equal(isImagePermissionGranted('', mockPermissions), false);
    });

    it('実際の data/image_permissions.json では現状どのメーカーも許可されていない（すべて false）', () => {
      assert.equal(isImagePermissionGranted('forest'), false);
      assert.equal(isImagePermissionGranted('valkein'), false);
      assert.equal(isImagePermissionGranted('daiwa'), false);
    });
  });

  describe('tryDownloadOfficialImage の掲載許可ガード', () => {
    const mockPermissions: ImagePermissionsMap = {
      allowedBrand: { status: 'allowed', date: '2026-12-24', conditions: null },
      deniedBrand: { status: 'denied', date: '2026-12-24', conditions: null },
      unrequestedBrand: { status: 'unrequested', date: null, conditions: null },
    };

    it('許可のないメーカー（denied / unrequested / 未登録）は URL が有効でも画像を取得せず undefined を返す', async () => {
      // ネットワークアクセスを発生させずに即座にガードされることを確認
      const deniedRes = await tryDownloadOfficialImage(
        'https://example.com/product',
        '/images/lures/denied.jpg',
        false,
        'deniedBrand',
        mockPermissions
      );
      assert.equal(deniedRes, undefined);

      const unrequestedRes = await tryDownloadOfficialImage(
        'https://example.com/product',
        '/images/lures/unrequested.jpg',
        false,
        'unrequestedBrand',
        mockPermissions
      );
      assert.equal(unrequestedRes, undefined);

      const unregisteredRes = await tryDownloadOfficialImage(
        'https://example.com/product',
        '/images/lures/unregistered.jpg',
        false,
        'nonExistentBrand',
        mockPermissions
      );
      assert.equal(unregisteredRes, undefined);
    });

    it('実データの全メーカーに対して tryDownloadOfficialImage は許可がないためスキップする', async () => {
      const res = await tryDownloadOfficialImage(
        'https://forestjp.com/products/miu/',
        '/images/lures/forest-miu.jpg',
        false,
        'forest'
      );
      assert.equal(res, undefined);
    });
  });
});
