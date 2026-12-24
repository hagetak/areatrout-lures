import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { toLooseSearchKey, getBrandAliases, getLureAliases } from './searchAliases';
import { getSearchItems } from './data';
import { searchItems } from './search';

describe('toLooseSearchKey', () => {
  test('スペース・中黒・アポストロフィ・ピリオド・ハイフンを取り除く', () => {
    assert.equal(toLooseSearchKey('ディープクラ・ピー MAX'), 'ディープクラピーmax');
    assert.equal(toLooseSearchKey("B'FREEZE 48LB FJ"), 'bfreeze48lbfj');
    assert.equal(toLooseSearchKey('B’FREEZE'), 'bfreeze');
    assert.equal(toLooseSearchKey('D-コンタクト 50'), 'dコンタクト50');
    assert.equal(toLooseSearchKey('No. 1.5'), 'no15');
    assert.equal(toLooseSearchKey('Forest・S-CRA'), 'forestscra');
  });

  test('ギリシャ文字 α β γ δ をアルファ・ベータ・ガンマ・デルタに置き換える', () => {
    assert.equal(toLooseSearchKey('クロボールγ'), 'クロボールガンマ');
    assert.equal(toLooseSearchKey('KUROBALL γ'), 'kuroballガンマ');
    assert.equal(toLooseSearchKey('タイプα'), 'タイプアルファ');
    assert.equal(toLooseSearchKey('モデルβ'), 'モデルベータ');
    assert.equal(toLooseSearchKey('バージョンδ'), 'バージョンデルタ');
    assert.equal(toLooseSearchKey('ΑΒΓΔ'), 'アルファベータガンマデルタ');
  });

  test('長音符（ー）は保持する', () => {
    assert.equal(toLooseSearchKey('ディープクラピー'), 'ディープクラピー');
    assert.equal(toLooseSearchKey('ハイバースト'), 'ハイバースト');
  });

  test('空文字・スペースのみの入力で安全に空文字を返す', () => {
    assert.equal(toLooseSearchKey(''), '');
    assert.equal(toLooseSearchKey('   '), '');
  });
});

describe('getBrandAliases / getLureAliases', () => {
  test('メーカーのカタカナ表記エイリアスを取得できる', () => {
    assert.deepEqual(getBrandAliases('valkein'), ['ヴァルケイン']);
    assert.deepEqual(getBrandAliases('nories'), ['ノリーズ']);
    assert.deepEqual(getBrandAliases('smith'), ['スミス']);
  });

  test('未登録のメーカー・ルアーの場合は空配列を返す', () => {
    assert.deepEqual(getBrandAliases('non-existent-brand'), []);
    assert.deepEqual(getLureAliases('non-existent-lure'), []);
  });
});

describe('カタカナ表記・記号なし・読み方での検索テスト (searchItems)', () => {
  const items = getSearchItems();

  test('「ディープクラピー」で lucky-craft-deep-crapea-max が見つかる', () => {
    const results = searchItems(items, 'ディープクラピー', 5);
    const found = results.some((item) => item.slug === 'lucky-craft-deep-crapea-max');
    assert.ok(found, '検索結果に lucky-craft-deep-crapea-max が含まれること');
  });

  test('「ビーフリーズ」で lucky-craft-bfreeze-48lb-fj が見つかる', () => {
    const results = searchItems(items, 'ビーフリーズ', 5);
    const found = results.some((item) => item.slug === 'lucky-craft-bfreeze-48lb-fj');
    assert.ok(found, '検索結果に lucky-craft-bfreeze-48lb-fj が含まれること');
  });

  test('「クロボールガンマ」で timon-kuroball-gamma が見つかる', () => {
    const results = searchItems(items, 'クロボールガンマ', 5);
    const found = results.some((item) => item.slug === 'timon-kuroball-gamma');
    assert.ok(found, '検索結果に timon-kuroball-gamma が含まれること');
  });

  test('「クロボール ガンマ」のようにスペースを入れても timon-kuroball-gamma が見つかる', () => {
    const results = searchItems(items, 'クロボール ガンマ', 5);
    const found = results.some((item) => item.slug === 'timon-kuroball-gamma');
    assert.ok(found, '検索結果に timon-kuroball-gamma が含まれること');
  });

  test('メーカーのカタカナ表記で見つかる（ヴァルケイン・ノリーズ・スミスなど）', () => {
    const valkeinResults = searchItems(items, 'ヴァルケイン', 5);
    assert.ok(
      valkeinResults.some((item) => item.slug === 'valkein' && item.type === 'brand'),
      '「ヴァルケイン」でメーカー ValkeIN が見つかること'
    );

    const noriesResults = searchItems(items, 'ノリーズ', 5);
    assert.ok(
      noriesResults.some((item) => item.slug === 'nories' && item.type === 'brand'),
      '「ノリーズ」でメーカー NORIES が見つかること'
    );

    const smithResults = searchItems(items, 'スミス', 5);
    assert.ok(
      smithResults.some((item) => item.slug === 'smith' && item.type === 'brand'),
      '「スミス」でメーカー SMITH が見つかること'
    );

    const timonResults = searchItems(items, 'ティモン', 5);
    assert.ok(
      timonResults.some((item) => item.slug === 'timon' && item.type === 'brand'),
      '「ティモン」でメーカー Timon が見つかること'
    );
  });
});
