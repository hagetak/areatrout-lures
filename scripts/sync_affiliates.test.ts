import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractWeightsFromTitle,
  isWeightMatching,
  scoreRakutenCandidate,
  EXCLUDED_ITEM_KEYWORDS,
  type RakutenItem,
} from './sync_affiliates';

describe('extractWeightsFromTitle', () => {
  test('半角・全角・空白・グラム表記から正しく自重（g）を抽出できる', () => {
    assert.deepEqual(extractWeightsFromTitle('フォレスト パル 1.6g #01 赤金'), [1.6]);
    assert.deepEqual(extractWeightsFromTitle('フォレスト パル 2.5g'), [2.5]);
    assert.deepEqual(extractWeightsFromTitle('フォレスト ミュー １．５ｇ オレ金'), [1.5]);
    assert.deepEqual(extractWeightsFromTitle('ヴァルケイン ハイバースト 1.8 g'), [1.8]);
    assert.deepEqual(extractWeightsFromTitle('ダイワ プレッソ スプーン 2.2グラム'), [2.2]);
  });

  test('全長 (mm) や品番などの数字を重量と誤認しない', () => {
    assert.deepEqual(extractWeightsFromTitle('フォレスト ジャークラン 50F 50mm 1.4g'), [1.4]);
    assert.deepEqual(extractWeightsFromTitle('ヴァルケイン ヴァルキャノン 25mm 1.8g #10フック'), [1.8]);
    assert.deepEqual(extractWeightsFromTitle('フォレスト パル 50F'), []);
  });

  test('複数重量が記載されている場合はすべて抽出する', () => {
    assert.deepEqual(extractWeightsFromTitle('フォレスト パル 1.6g / 2.5g 兼用'), [1.6, 2.5]);
  });
});

describe('isWeightMatching', () => {
  test('ターゲット重量とタイトル記載の重さが一致する場合 matched=true', () => {
    const res = isWeightMatching('フォレスト パル 1.6g #01 赤金', 1.6, '1.6g');
    assert.equal(res.matched, true);
    assert.equal(res.rejected, false);
  });

  test('ターゲット重量と異なる重さがタイトルに記載されている場合 rejected=true', () => {
    const res = isWeightMatching('フォレスト パル 2.5g #01 赤金', 1.6, '1.6g');
    assert.equal(res.matched, false);
    assert.equal(res.rejected, true);
    assert.match(res.reason ?? '', /不一致/);
  });

  test('スプーンなどの重量バリエーションでタイトルに重さ記載がない場合は rejected=true', () => {
    const res = isWeightMatching('フォレスト パル 赤金', 1.6, '1.6g');
    assert.equal(res.matched, false);
    assert.equal(res.rejected, true);
    assert.match(res.reason ?? '', /重さ表記がないため弾く/);
  });

  test('プラグなどの型番バリエーション（50F）で重さ未記載のタイトルは弾かない', () => {
    const res = isWeightMatching('フォレスト ジャークラン 50F', 1.4, '50F');
    assert.equal(res.matched, false);
    assert.equal(res.rejected, false);
  });

  test('プラグなどの型番バリエーション（21F: 0.9g）で異なる重さ（1.1g）がタイトルにある場合は弾く', () => {
    const res = isWeightMatching('フォレスト エスクラ 21SS 1.1g', 0.9, '21F');
    assert.equal(res.matched, false);
    assert.equal(res.rejected, true);
  });
});

describe('scoreRakutenCandidate - 重さ違いの商品を弾く検証', () => {
  const brand = 'Forest';
  const lure = 'PAL';
  const options = { brandNameJa: 'フォレスト', lureNameJa: 'パル' };

  test('探している重さ（1.6g）と異なる重さ（2.5g, 3.8g）の商品は確実に不採用 (-1) になる', () => {
    const item25: RakutenItem = {
      itemCode: 'shop:10001',
      itemName: 'フォレスト パル 2.5g #01 赤金 トラウト スプーン',
      itemPrice: 550,
      availability: 1,
    };
    const score25 = scoreRakutenCandidate(item25, brand, lure, '1.6g', 1.6, options);
    assert.equal(score25, -1, '2.5g の商品は弾かれること');

    const item38: RakutenItem = {
      itemCode: 'shop:10002',
      itemName: 'Forest PAL 3.8g #02 青銀 エリア トラウト',
      itemPrice: 580,
      availability: 1,
    };
    const score38 = scoreRakutenCandidate(item38, brand, lure, '1.6g', 1.6, options);
    assert.equal(score38, -1, '3.8g の商品は弾かれること');
  });

  test('探している重さ（1.6g）と一致する商品は高スコアで採用される（日本語タイトル・英語タイトルの両方）', () => {
    const itemJa: RakutenItem = {
      itemCode: 'shop:10003',
      itemName: 'フォレスト パル 1.6g #01 赤金 エリア トラウト スプーン',
      itemPrice: 550,
      availability: 1,
      reviewCount: 3,
    };
    const scoreJa = scoreRakutenCandidate(itemJa, brand, lure, '1.6g', 1.6, options);
    assert.ok(scoreJa >= 75, `1.6g 日本語商品は採用基準 (>=75) を満たすこと: score=${scoreJa}`);

    const itemEn: RakutenItem = {
      itemCode: 'shop:10004',
      itemName: 'Forest PAL 1.6g #01 Red Gold Area Trout Spoon',
      itemPrice: 550,
      availability: 1,
      reviewCount: 2,
    };
    const scoreEn = scoreRakutenCandidate(itemEn, brand, lure, '1.6g', 1.6, options);
    assert.ok(scoreEn >= 75, `1.6g 英語商品は採用基準 (>=75) を満たすこと: score=${scoreEn}`);
  });

  test('スプーン（1.6g）でタイトルに重さが書かれていない商品は弾かれる', () => {
    const itemNoWeight: RakutenItem = {
      itemCode: 'shop:10005',
      itemName: 'フォレスト パル #01 赤金 エリア トラウト スプーン',
      itemPrice: 550,
      availability: 1,
    };
    const score = scoreRakutenCandidate(itemNoWeight, brand, lure, '1.6g', 1.6, options);
    assert.equal(score, -1, '重さ不明の商品は弾かれること');
  });
});

describe('scoreRakutenCandidate - エリア特有の付属品・まとめ売りの除外検証', () => {
  const brand = 'Forest';
  const lure = 'MIU';

  test('ケース・ワレット類が含まれる商品は弾かれる (-1)', () => {
    const keywords = ['スプーンケース', 'ルアーケース', 'ワレット', 'スプーンワレット', 'ルアーワレット', 'タックルボックス', 'バッカン'];
    for (const kw of keywords) {
      const item: RakutenItem = {
        itemCode: `shop:${kw}`,
        itemName: `フォレスト ミュー 2.2g 収納 ${kw}`,
        itemPrice: 1500,
        availability: 1,
      };
      const score = scoreRakutenCandidate(item, brand, lure, '2.2g', 2.2);
      assert.equal(score, -1, `${kw} は除外されること`);
    }
  });

  test('フック単体・パーツ類が含まれる商品は弾かれる (-1)', () => {
    const keywords = ['フック単体', '替えフック', 'スペアフック', '交換フック', 'トレブルフック', 'シングルフック', 'スプリットリング', 'スナップ'];
    for (const kw of keywords) {
      const item: RakutenItem = {
        itemCode: `shop:${kw}`,
        itemName: `フォレスト ミュー 2.2g 適合 ${kw}`,
        itemPrice: 400,
        availability: 1,
      };
      const score = scoreRakutenCandidate(item, brand, lure, '2.2g', 2.2);
      assert.equal(score, -1, `${kw} は除外されること`);
    }
  });

  test('カラーセット・福袋・まとめ売りが含まれる商品は弾かれる (-1)', () => {
    const titles = [
      'フォレスト ミュー 2.2g 人気カラーセット 5色',
      'フォレスト ミュー 2.2g セット販売',
      'フォレスト ミュー 2.2g まとめ売り 10枚セット',
      'フォレスト ミュー 2.2g 2026年 新春福袋',
      'フォレスト ミュー 2.2g アソートセット',
      'フォレスト ミュー 2.2g 5枚セット お買い得',
      'フォレスト ミュー 2.2g 3個セット',
    ];
    for (const itemName of titles) {
      const item: RakutenItem = {
        itemCode: 'shop:set',
        itemName,
        itemPrice: 2500,
        availability: 1,
      };
      const score = scoreRakutenCandidate(item, brand, lure, '2.2g', 2.2);
      assert.equal(score, -1, `"${itemName}" はセット売りとして除外されること`);
    }
  });

  test('周辺用品（リリーサー・ロッドスタンド等）や中古品が弾かれる (-1)', () => {
    const titles = [
      'フォレスト ミュー 2.2g 対応 フックリリーサー',
      'フォレスト ミュー 2.2g 装着可能 ロッドスタンド',
      '【中古】フォレスト ミュー 2.2g 状態良好',
    ];
    for (const itemName of titles) {
      const item: RakutenItem = {
        itemCode: 'shop:misc',
        itemName,
        itemPrice: 1200,
        availability: 1,
      };
      const score = scoreRakutenCandidate(item, brand, lure, '2.2g', 2.2);
      assert.equal(score, -1, `"${itemName}" は除外されること`);
    }
  });

  test('EXCLUDED_ITEM_KEYWORDS にエリア特有のワードが網羅されている', () => {
    assert.ok(EXCLUDED_ITEM_KEYWORDS.includes('スプーンケース'));
    assert.ok(EXCLUDED_ITEM_KEYWORDS.includes('ワレット'));
    assert.ok(EXCLUDED_ITEM_KEYWORDS.includes('フック単体'));
    assert.ok(EXCLUDED_ITEM_KEYWORDS.includes('カラーセット'));
    assert.ok(EXCLUDED_ITEM_KEYWORDS.includes('福袋'));
    assert.ok(EXCLUDED_ITEM_KEYWORDS.includes('まとめ売り'));
  });
});

describe('ドライラン5件の判定検証（採用・不採用と理由）', () => {
  test('Case 1: Forest PAL 1.6g - 同名・重さ一致の商品は採用される', () => {
    const item: RakutenItem = {
      itemCode: 'forest:pal-16',
      itemName: 'フォレスト パル 1.6g #01 赤金 エリア トラウト スプーン',
      itemPrice: 550,
      availability: 1,
    };
    const score = scoreRakutenCandidate(item, 'Forest', 'PAL', '1.6g', 1.6, {
      brandNameJa: 'フォレスト',
      lureNameJa: 'パル',
    });
    assert.ok(score >= 75, `採用判定となること (score=${score})`);
  });

  test('Case 2: Forest PAL 1.6g - 同名だが重さ違い（2.5g）の商品は不採用になる', () => {
    const item: RakutenItem = {
      itemCode: 'forest:pal-25',
      itemName: 'フォレスト パル 2.5g #01 赤金 トラウト スプーン',
      itemPrice: 550,
      availability: 1,
    };
    const score = scoreRakutenCandidate(item, 'Forest', 'PAL', '1.6g', 1.6, {
      brandNameJa: 'フォレスト',
      lureNameJa: 'パル',
    });
    assert.equal(score, -1, '重さ違いのため不採用 (-1)');
  });

  test('Case 3: Forest MIU 2.2g - ワレット（ケース付属品）商品は不採用になる', () => {
    const item: RakutenItem = {
      itemCode: 'forest:miu-wallet',
      itemName: 'フォレスト ミュー 2.2g スプーンワレット 収納ケース',
      itemPrice: 1800,
      availability: 1,
    };
    const score = scoreRakutenCandidate(item, 'Forest', 'MIU', '2.2g', 2.2, {
      brandNameJa: 'フォレスト',
      lureNameJa: 'ミュー',
    });
    assert.equal(score, -1, '除外ワード「ワレット」のため不採用 (-1)');
  });

  test('Case 4: ValkeIN HI BURST 1.6g - 5枚セット・まとめ売り商品は不採用になる', () => {
    const item: RakutenItem = {
      itemCode: 'valkein:hiburst-set',
      itemName: 'ヴァルケイン ハイバースト 1.6g 5枚セット 人気カラーまとめ売り',
      itemPrice: 2800,
      availability: 1,
    };
    const score = scoreRakutenCandidate(item, 'ValkeIN', 'HI BURST', '1.6g', 1.6, {
      brandNameJa: 'ヴァルケイン',
      lureNameJa: 'ハイバースト',
    });
    assert.equal(score, -1, 'まとめ売りパターンのため不採用 (-1)');
  });

  test('Case 5: NORIES BOTTOM CHOPPER 1.2g - 替えフック単体商品は不採用になる', () => {
    const item: RakutenItem = {
      itemCode: 'nories:bottom-chopper-hook',
      itemName: 'ノリーズ ボトムチョッパー 適合 替えフック 10本入',
      itemPrice: 495,
      availability: 1,
    };
    const score = scoreRakutenCandidate(item, 'NORIES', 'BOTTOM CHOPPER', '1.2g', 1.2, {
      brandNameJa: 'ノリーズ',
      lureNameJa: 'ボトムチョッパー',
    });
    assert.equal(score, -1, '除外ワード「替えフック」のため不採用 (-1)');
  });
});
