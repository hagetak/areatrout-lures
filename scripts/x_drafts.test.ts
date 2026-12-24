import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCENARIOS } from '../lib/scenarios';
import type { Lure } from '../lib/types';
import {
  X_URL_LENGTH,
  buildComparisonDraft,
  buildNewOrUpdatedDraft,
  buildScenarioDraft,
  countXLength,
  findComparisonPairs,
  formatDraftsMarkdown,
  generateAllDrafts,
  generateComparisonDrafts,
  generateNewOrUpdatedDrafts,
  generateScenarioDrafts,
  isWithinXLimit,
  parseArgs,
} from './x_drafts';

// 絵文字の検出用正規表現（代表的な Unicode 絵文字ブロック）
const EMOJI_REGEX =
  /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F200}-\u{1F2FF}]/u;

describe('scripts/x_drafts', () => {
  describe('文字数の数え方（countXLength / isWithinXLimit）', () => {
    it('URL単体を渡したとき、長さにかかわらず23字として数える', () => {
      assert.equal(countXLength('https://areatrout.jp/'), X_URL_LENGTH);
      assert.equal(countXLength('https://areatrout.jp/lures/forest-miu/'), X_URL_LENGTH);
      // 非常に長いURLでも23字
      const longUrl =
        'https://areatrout.jp/lures/very-long-brand-and-very-long-lure-slug-name-with-many-parameters/?foo=bar&baz=qux';
      assert.equal(countXLength(longUrl), X_URL_LENGTH);
    });

    it('複数のURLが含まれる場合、各URLが23字として数えられる', () => {
      const text = 'https://areatrout.jp/lures/lure-1/\nhttps://areatrout.jp/lures/lure-2/';
      // URL2個 (23 * 2 = 46) + 改行1個 (0.5) = 46.5
      assert.equal(countXLength(text), 46.5);
    });

    it('全角文字は1字、半角文字は0.5字として数える', () => {
      assert.equal(countXLength('あいうえお'), 5);
      assert.equal(countXLength('abcde'), 2.5);
      assert.equal(countXLength('ｱｲｳｴｵ'), 2.5); // 半角カタカナ
      assert.equal(countXLength('あaいbう'), 4); // 全角3 + 半角2(1) = 4
    });

    it('本文とURLが混在するとき、URL部分だけを23字として合算する', () => {
      // 「エリアトラウトルアー図鑑」は全角12文字
      const text = 'エリアトラウトルアー図鑑 https://areatrout.jp/lures/forest-miu/';
      // 全角12文字 (12) + 半角スペース (0.5) + URL (23) = 35.5
      assert.equal(countXLength(text), 12 + 0.5 + 23);
    });

    it('140字の判定が境界値で正しく動作する', () => {
      const exact140 = 'あ'.repeat(140);
      assert.equal(countXLength(exact140), 140);
      assert.equal(isWithinXLimit(exact140), true);

      const over141 = 'あ'.repeat(141);
      assert.equal(countXLength(over141), 141);
      assert.equal(isWithinXLimit(over141), false);

      // 半角280文字 = 140字
      const half280 = 'a'.repeat(280);
      assert.equal(countXLength(half280), 140);
      assert.equal(isWithinXLimit(half280), true);

      const half281 = 'a'.repeat(281);
      assert.equal(countXLength(half281), 140.5);
      assert.equal(isWithinXLimit(half281), false);

      // URL(23字) + 半角スペース2つ(1字) + 全角116文字(116字) = 140字
      const urlAndExact = `https://areatrout.jp/lures/test/  ${'あ'.repeat(116)}`;
      assert.equal(countXLength(urlAndExact), 140);
      assert.equal(isWithinXLimit(urlAndExact), true);

      // URL(23字) + 半角スペース2つ(1字) + 全角117文字(117字) = 141字
      const urlAndOver = `https://areatrout.jp/lures/test/  ${'あ'.repeat(117)}`;
      assert.equal(countXLength(urlAndOver), 141);
      assert.equal(isWithinXLimit(urlAndOver), false);
    });
  });

  describe('新着・更新下書き（buildNewOrUpdatedDraft）', () => {
    const mockLure: Lure = {
      id: 'test-spoon',
      brandId: 'test-brand',
      name: 'Test Spoon',
      nameJa: 'テストスプーン',
      category: 'spoon',
      buoyancy: 'sinking',
      bodyMaterial: 'metal',
      targetFish: ['rainbow'],
      slug: 'test-spoon',
      variations: [
        { name: '1.5g', weightG: 1.5 },
        { name: '2.0g', weightG: 2.0 },
      ],
      lastUpdatedAt: '2026-12-20T00:00:00.000Z',
    };

    it('140字以内で下書きを生成し、URLとハッシュタグが含まれる', () => {
      const draft = buildNewOrUpdatedDraft(mockLure, 'テストメーカー', 'https://areatrout.jp');
      assert.ok(draft !== null, '下書きが生成されること');
      assert.ok(isWithinXLimit(draft), '140字以内であること');
      assert.ok(draft.includes('https://areatrout.jp/lures/test-spoon/'), 'URLを含むこと');
      assert.ok(draft.includes('#エリアトラウト'), '#エリアトラウトタグを含むこと');
      assert.ok(draft.includes('#スプーン'), 'カテゴリタグを含むこと');

      // ハッシュタグ数の確認（2個まで）
      const tags: string[] = draft.match(/#\S+/g) ?? [];
      assert.ok(tags.length <= 2, `ハッシュタグは2個まで（実際: ${tags.length}）`);

      // 絵文字を含まないこと
      assert.equal(EMOJI_REGEX.test(draft), false, '絵文字を含まないこと');
    });

    it('データに無い項目を出さない（variations が空の場合、自重行を出力しない）', () => {
      const lureWithoutWeight: Lure = {
        ...mockLure,
        variations: [],
      };
      const draft = buildNewOrUpdatedDraft(lureWithoutWeight, 'テストメーカー', 'https://areatrout.jp');
      assert.ok(draft !== null);
      assert.equal(draft.includes('自重:'), false, '自重行が含まれないこと');
      // 主観的評価語や架空の惹句が含まれないこと
      assert.equal(draft.includes('おすすめ'), false);
      assert.equal(draft.includes('釣れる'), false);
      assert.equal(draft.includes('大人気'), false);
    });

    it('140字を超える場合は null を返す', () => {
      const extremelyLongLure: Lure = {
        ...mockLure,
        name: 'A'.repeat(200),
        nameJa: '超'.repeat(150),
      };
      const draft = buildNewOrUpdatedDraft(extremelyLongLure, 'テストメーカー', 'https://areatrout.jp');
      assert.equal(draft, null, '140字を超える場合は出力しない');
    });
  });

  describe('シチュエーション下書き（buildScenarioDraft）', () => {
    it('全シチュエーションで140字以内の下書きが生成できる', () => {
      for (const scenario of SCENARIOS) {
        const draft = buildScenarioDraft(scenario, 'https://areatrout.jp');
        assert.ok(draft !== null, `シナリオ ${scenario.id} の下書きが生成できること`);
        assert.ok(isWithinXLimit(draft), `シナリオ ${scenario.id} が140字以内であること`);
        assert.ok(
          draft.includes(`https://areatrout.jp/scenarios/${scenario.id}/`),
          'シナリオURLを含むこと'
        );
        assert.ok(draft.includes('#エリアトラウト'), '#エリアトラウトを含むこと');

        // ハッシュタグは2個まで
        const tags: string[] = draft.match(/#\S+/g) ?? [];
        assert.ok(tags.length <= 2, 'ハッシュタグは2個まで');

        // 絵文字を含まない
        assert.equal(EMOJI_REGEX.test(draft), false, '絵文字を含まないこと');

        // 定義済みの説明文以外の架空の煽り文句が入っていないこと
        assert.ok(draft.includes(scenario.description));
      }
    });
  });

  describe('比較下書き（buildComparisonDraft / findComparisonPairs）', () => {
    const lure1: Lure = {
      id: 'lure-a',
      brandId: 'brand-a',
      name: 'Lure A',
      nameJa: 'ルアーA',
      category: 'crank',
      buoyancy: 'floating',
      bodyMaterial: 'plastic',
      targetFish: ['rainbow'],
      slug: 'lure-a',
      variations: [{ name: 'F', weightG: 2.1 }],
    };

    const lure2: Lure = {
      id: 'lure-b',
      brandId: 'brand-b',
      name: 'Lure B',
      nameJa: 'ルアーB',
      category: 'crank',
      buoyancy: 'floating',
      bodyMaterial: 'plastic',
      targetFish: ['rainbow'],
      slug: 'lure-b',
      variations: [{ name: 'F', weightG: 2.2 }],
    };

    it('140字以内で2本のルアーURLを含む比較下書きを生成できる', () => {
      const draft = buildComparisonDraft(lure1, lure2, 'メーカーA', 'メーカーB', 2.1, 2.2, 'https://areatrout.jp');
      assert.ok(draft !== null);
      assert.ok(isWithinXLimit(draft), '140字以内であること');
      assert.ok(draft.includes('https://areatrout.jp/lures/lure-a/'), 'lure1 の URL を含むこと');
      assert.ok(draft.includes('https://areatrout.jp/lures/lure-b/'), 'lure2 の URL を含むこと');
      assert.ok(draft.includes('2.1g'));
      assert.ok(draft.includes('2.2g'));
      assert.ok(draft.includes('#エリアトラウト'));

      // ハッシュタグは2個まで
      const tags: string[] = draft.match(/#\S+/g) ?? [];
      assert.ok(tags.length <= 2, 'ハッシュタグは2個まで');

      // 絵文字を含まない
      assert.equal(EMOJI_REGEX.test(draft), false, '絵文字を含まないこと');
    });

    it('同カテゴリで自重差が 0.3g 以内のペアを正しく抽出する', () => {
      const pairs = findComparisonPairs([lure1, lure2], 10);
      assert.equal(pairs.length, 1);
      assert.equal(pairs[0].lure1.id, 'lure-a');
      assert.equal(pairs[0].lure2.id, 'lure-b');
      assert.equal(pairs[0].weight1, 2.1);
      assert.equal(pairs[0].weight2, 2.2);
    });

    it('同一メーカーのルアー同士は比較ペアに選出しない', () => {
      const sameBrandLure2: Lure = {
        ...lure2,
        brandId: 'brand-a', // 同じメーカー
      };
      const pairs = findComparisonPairs([lure1, sameBrandLure2], 10);
      assert.equal(pairs.length, 0, '同一メーカーのペアは作らない');
    });
  });

  describe('実データでの全体生成と Markdown 出力', () => {
    it('個別ジェネレータ関数がそれぞれ指定件数以下の下書きを返す', () => {
      const all = generateAllDrafts({ days: 30, limit: 3 });
      assert.ok(all.newOrUpdated.length <= 3);
      assert.ok(all.scenarios.length <= 3);
      assert.ok(all.comparisons.length <= 3);

      const scenarioDrafts = generateScenarioDrafts(SCENARIOS, { limit: 2 });
      assert.equal(scenarioDrafts.length, 2);

      const newDrafts = generateNewOrUpdatedDrafts([], new Map(), { limit: 5 });
      assert.equal(newDrafts.length, 0);

      const comparisonDrafts = generateComparisonDrafts([], new Map(), { limit: 5 });
      assert.equal(comparisonDrafts.length, 0);
    });

    it('generateAllDrafts で生成された全ての下書きが 140 字以内で絵文字を含まない', () => {
      const result = generateAllDrafts({ days: 30, limit: 10 });

      assert.ok(result.newOrUpdated.length > 0, '新着・更新下書きが1件以上あること');
      assert.ok(result.scenarios.length > 0, 'シチュエーション下書きが1件以上あること');
      assert.ok(result.comparisons.length > 0, '比較下書きが1件以上あること');

      for (const draft of [...result.newOrUpdated, ...result.scenarios, ...result.comparisons]) {
        assert.ok(isWithinXLimit(draft), `140字以内であること: ${draft}`);
        assert.equal(EMOJI_REGEX.test(draft), false, `絵文字を含まないこと: ${draft}`);
        const tags: string[] = draft.match(/#\S+/g) ?? [];
        assert.ok(tags.length <= 2, `ハッシュタグは2個まで: ${tags.join(' ')}`);
        assert.ok(tags.includes('#エリアトラウト'), '#エリアトラウトタグを含むこと');
      }
    });

    it('formatDraftsMarkdown が Markdown 文字列を出力する', () => {
      const result = generateAllDrafts({ days: 14, limit: 3 });
      const md = formatDraftsMarkdown(result, { days: 14, limit: 3 });

      assert.ok(md.startsWith('# X (Twitter) 投稿下書き一覧'));
      assert.ok(md.includes('## 1. 新着・更新ルアー'));
      assert.ok(md.includes('## 2. シチュエーション別ルアー'));
      assert.ok(md.includes('## 3. スペック比較'));
      assert.ok(md.includes('```text'));
    });
  });

  describe('CLI 引数パース（parseArgs）', () => {
    it('既定値が days: 14, limit: 10 であること', () => {
      const args = parseArgs([]);
      assert.deepEqual(args, { days: 14, limit: 10 });
    });

    it('--days と --limit を正しく解釈できること', () => {
      const args = parseArgs(['--days', '7', '--limit', '5']);
      assert.deepEqual(args, { days: 7, limit: 5 });
    });

    it('不正な値が指定された場合は既定値にフォールバックすること', () => {
      const args = parseArgs(['--days', 'abc', '--limit', '-1']);
      assert.deepEqual(args, { days: 14, limit: 10 });
    });
  });
});
