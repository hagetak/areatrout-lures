import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ITEMS_PER_PAGE,
  ITEMS_PER_PAGE_OPTIONS,
  buildPaginationUrl,
  clampPage,
  getLureListSignature,
  getTotalPages,
  isValidItemsPerPage,
  paginateItems,
  parsePageParam,
  parsePerPageParam,
  readPaginationFromSearchParams,
  updateBrowserPaginationUrl,
  type HistoryLike,
  type LocationLike,
} from './pagination';

describe('pagination constants & validation', () => {
  test('既定の表示件数は 25、選択肢は 25 / 50 / 100 である', () => {
    assert.equal(DEFAULT_ITEMS_PER_PAGE, 25);
    assert.deepEqual([...ITEMS_PER_PAGE_OPTIONS], [25, 50, 100]);
  });

  test('isValidItemsPerPage は許可された件数のみ true を返す', () => {
    assert.equal(isValidItemsPerPage(25), true);
    assert.equal(isValidItemsPerPage(50), true);
    assert.equal(isValidItemsPerPage(100), true);
    assert.equal(isValidItemsPerPage(24), false);
    assert.equal(isValidItemsPerPage(0), false);
    assert.equal(isValidItemsPerPage(-25), false);
    assert.equal(isValidItemsPerPage(200), false);
    assert.equal(isValidItemsPerPage(Number.NaN), false);
  });
});

describe('query parameter parsing', () => {
  test('parsePageParam は正の整数のみ受理し、不正値は 1 にフォールバックする', () => {
    assert.equal(parsePageParam('1'), 1);
    assert.equal(parsePageParam('3'), 3);
    assert.equal(parsePageParam(' 12 '), 12);
    assert.equal(parsePageParam('02'), 2);

    assert.equal(parsePageParam(null), 1);
    assert.equal(parsePageParam(undefined), 1);
    assert.equal(parsePageParam(''), 1);
    assert.equal(parsePageParam('0'), 1);
    assert.equal(parsePageParam('-2'), 1);
    assert.equal(parsePageParam('1.5'), 1);
    assert.equal(parsePageParam('2abc'), 1);
    assert.equal(parsePageParam('abc'), 1);
    assert.equal(parsePageParam('99999999999999999999'), 1);
  });

  test('parsePerPageParam は 25 / 50 / 100 のみ受理し、それ以外はフォールバック値を返す', () => {
    assert.equal(parsePerPageParam('25'), 25);
    assert.equal(parsePerPageParam('50'), 50);
    assert.equal(parsePerPageParam(' 100 '), 100);

    assert.equal(parsePerPageParam(null), 25);
    assert.equal(parsePerPageParam(undefined), 25);
    assert.equal(parsePerPageParam(''), 25);
    assert.equal(parsePerPageParam('24'), 25);
    assert.equal(parsePerPageParam('30'), 25);
    assert.equal(parsePerPageParam('9999'), 25);
    assert.equal(parsePerPageParam('50abc'), 25);
    assert.equal(parsePerPageParam('invalid', 50), 50);
  });

  test('readPaginationFromSearchParams は URLSearchParams から page と perPage を読み取る', () => {
    assert.deepEqual(readPaginationFromSearchParams(new URLSearchParams('')), {
      page: 1,
      perPage: 25,
    });
    assert.deepEqual(readPaginationFromSearchParams(new URLSearchParams('page=4&perPage=50')), {
      page: 4,
      perPage: 50,
    });
    assert.deepEqual(readPaginationFromSearchParams(new URLSearchParams('page=bad&perPage=100')), {
      page: 1,
      perPage: 100,
    });
    assert.deepEqual(readPaginationFromSearchParams(null, 50), {
      page: 1,
      perPage: 50,
    });
  });
});

describe('getTotalPages / clampPage / paginateItems', () => {
  test('214件に対する 25 / 50 / 100 件表示の総ページ数と各ページ範囲が正確である', () => {
    const items = Array.from({ length: 214 }, (_, i) => ({ id: `lure-${i + 1}` }));

    assert.equal(getTotalPages(214, 25), 9);
    assert.equal(getTotalPages(214, 50), 5);
    assert.equal(getTotalPages(214, 100), 3);

    // 25件表示: 1ページ目・3ページ目・最終ページ（9ページ目: 201〜214）
    const p1 = paginateItems(items, 1, 25);
    assert.equal(p1.page, 1);
    assert.equal(p1.totalPages, 9);
    assert.equal(p1.startCount, 1);
    assert.equal(p1.endCount, 25);
    assert.equal(p1.items.length, 25);
    assert.equal(p1.items[0].id, 'lure-1');
    assert.equal(p1.items[24].id, 'lure-25');

    const p3 = paginateItems(items, 3, 25);
    assert.equal(p3.startCount, 51);
    assert.equal(p3.endCount, 75);
    assert.equal(p3.items[0].id, 'lure-51');
    assert.equal(p3.items[24].id, 'lure-75');

    const p9 = paginateItems(items, 9, 25);
    assert.equal(p9.startCount, 201);
    assert.equal(p9.endCount, 214);
    assert.equal(p9.items.length, 14);
    assert.equal(p9.items[0].id, 'lure-201');
    assert.equal(p9.items[13].id, 'lure-214');

    // 50件表示: 最終ページ（5ページ目: 201〜214）
    const p50Last = paginateItems(items, 5, 50);
    assert.equal(p50Last.totalPages, 5);
    assert.equal(p50Last.startCount, 201);
    assert.equal(p50Last.endCount, 214);
    assert.equal(p50Last.items.length, 14);

    // 100件表示: 2ページ目（101〜200）・最終ページ（201〜214）
    const p100Second = paginateItems(items, 2, 100);
    assert.equal(p100Second.totalPages, 3);
    assert.equal(p100Second.startCount, 101);
    assert.equal(p100Second.endCount, 200);
    assert.equal(p100Second.items.length, 100);

    const p100Last = paginateItems(items, 3, 100);
    assert.equal(p100Last.startCount, 201);
    assert.equal(p100Last.endCount, 214);
    assert.equal(p100Last.items.length, 14);
  });

  test('空配列と範囲外ページ番号を安全に処理する', () => {
    assert.equal(getTotalPages(0, 25), 0);
    assert.equal(getTotalPages(10, 0), 0);

    const empty = paginateItems([], 3, 25);
    assert.deepEqual(empty, {
      items: [],
      page: 1,
      totalPages: 0,
      totalItems: 0,
      startIndex: 0,
      endIndex: 0,
      startCount: 0,
      endCount: 0,
    });

    const items = Array.from({ length: 30 }, (_, i) => i + 1);
    assert.equal(clampPage(0, 2), 1);
    assert.equal(clampPage(-5, 2), 1);
    assert.equal(clampPage(99, 2), 2);
    assert.equal(clampPage(Number.NaN, 2), 1);
    assert.equal(clampPage(2, 1), 1);

    const clamped = paginateItems(items, 99, 25);
    assert.equal(clamped.page, 2);
    assert.equal(clamped.startCount, 26);
    assert.equal(clamped.endCount, 30);
    assert.deepEqual(clamped.items, [26, 27, 28, 29, 30]);
  });
});

describe('buildPaginationUrl', () => {
  test('既定値（page=1, perPage=25）はクエリから省略し、クリーンな URL を返す', () => {
    assert.equal(
      buildPaginationUrl({ pathname: '/lures/', search: '?page=3&perPage=50' }, { page: 1, perPage: 25 }),
      '/lures/'
    );
    assert.equal(
      buildPaginationUrl({ pathname: '/', search: '' }, { page: 1, perPage: 25 }),
      '/'
    );
  });

  test('page > 1 と非既定 perPage をクエリへ反映し、既存パラメータとハッシュを保持する', () => {
    assert.equal(
      buildPaginationUrl({ pathname: '/lures/', search: '' }, { page: 3, perPage: 25 }),
      '/lures/?page=3'
    );
    assert.equal(
      buildPaginationUrl({ pathname: '/lures/', search: '' }, { page: 1, perPage: 50 }),
      '/lures/?perPage=50'
    );
    assert.equal(
      buildPaginationUrl(
        { pathname: '/', search: '?utm_source=x', hash: '#comparison-tool' },
        { page: 2, perPage: 100 }
      ),
      '/?utm_source=x&page=2&perPage=100#comparison-tool'
    );
    // page を 1 に戻しても utm_source・perPage・hash は残る
    assert.equal(
      buildPaginationUrl(
        { pathname: '/', search: '?utm_source=x&page=2&perPage=100', hash: '#comparison-tool' },
        { page: 1, perPage: 100 }
      ),
      '/?utm_source=x&perPage=100#comparison-tool'
    );
  });

  test('URL の組み立てと読み取りの往復で page / perPage が完全に一致する', () => {
    for (const perPage of ITEMS_PER_PAGE_OPTIONS) {
      for (const page of [1, 2, 5]) {
        const built = buildPaginationUrl({ pathname: '/lures/', search: '' }, { page, perPage });
        const url = new URL(built, 'https://example.com');
        const restored = readPaginationFromSearchParams(url.searchParams);
        assert.deepEqual(restored, { page, perPage });
      }
    }
  });
});

describe('updateBrowserPaginationUrl', () => {
  function createMockBrowserEnv(initialUrl: string) {
    const stack: string[] = [initialUrl];
    let index = 0;

    const getLocation = (): LocationLike => {
      const parsed = new URL(stack[index], 'https://example.com');
      return {
        pathname: parsed.pathname,
        search: parsed.search,
        hash: parsed.hash,
      };
    };

    const calls: { mode: 'push' | 'replace'; url: string }[] = [];

    const history: HistoryLike = {
      pushState(_data, _unused, url) {
        const next = String(url ?? '');
        stack.splice(index + 1);
        stack.push(next);
        index = stack.length - 1;
        calls.push({ mode: 'push', url: next });
      },
      replaceState(_data, _unused, url) {
        const next = String(url ?? '');
        stack[index] = next;
        calls.push({ mode: 'replace', url: next });
      },
    };

    return {
      get location() {
        return getLocation();
      },
      history,
      calls,
      stack,
      navigateTo(url: string) {
        history.pushState(null, '', url);
      },
      back() {
        if (index > 0) index -= 1;
      },
      currentUrl() {
        return stack[index];
      },
    };
  }

  test('一覧 → ページ移動・件数変更 → 詳細遷移 → 戻るボタンで元のページと件数が復元される', () => {
    const browser = createMockBrowserEnv('/lures/');

    // 表示件数を 50 件に変更
    updateBrowserPaginationUrl({ page: 1, perPage: 50 }, 'push', 25, {
      location: browser.location,
      history: browser.history,
    });
    assert.equal(browser.currentUrl(), '/lures/?perPage=50');

    // 3ページ目へ移動
    updateBrowserPaginationUrl({ page: 3, perPage: 50 }, 'push', 25, {
      location: browser.location,
      history: browser.history,
    });
    assert.equal(browser.currentUrl(), '/lures/?perPage=50&page=3');

    // 詳細ページへ遷移
    browser.navigateTo('/lures/smith-d-contact/');
    assert.equal(browser.currentUrl(), '/lures/smith-d-contact/');

    // ブラウザの戻るボタン
    browser.back();
    assert.equal(browser.currentUrl(), '/lures/?perPage=50&page=3');
    const restored = readPaginationFromSearchParams(
      new URL(browser.currentUrl(), 'https://example.com').searchParams
    );
    assert.deepEqual(restored, { page: 3, perPage: 50 });

    // もう1回戻ると 50件・1ページ目へ戻る
    browser.back();
    assert.equal(browser.currentUrl(), '/lures/?perPage=50');
  });

  test('絞り込み時の replace モードでは履歴を積まずに page だけリセットし perPage を維持する', () => {
    const browser = createMockBrowserEnv('/?page=3&perPage=50');

    const result = updateBrowserPaginationUrl({ page: 1, perPage: 50 }, 'replace', 25, {
      location: browser.location,
      history: browser.history,
    });

    assert.equal(result, '/?perPage=50');
    assert.equal(browser.stack.length, 1);
    assert.equal(browser.calls.length, 1);
    assert.equal(browser.calls[0].mode, 'replace');
  });

  test('遷移先 URL が現在と同じ場合は履歴操作を行わない', () => {
    const browser = createMockBrowserEnv('/lures/?page=2');

    const result = updateBrowserPaginationUrl({ page: 2, perPage: 25 }, 'push', 25, {
      location: browser.location,
      history: browser.history,
    });

    assert.equal(result, null);
    assert.equal(browser.calls.length, 0);
  });
});

describe('getLureListSignature', () => {
  test('同一 ID 列なら別の配列インスタンスでも同じ署名を返し、内容・順序が変わると別の署名になる', () => {
    const a = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const aClone = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const reordered = [{ id: 'b' }, { id: 'a' }, { id: 'c' }];
    const filtered = [{ id: 'a' }, { id: 'c' }];

    assert.equal(getLureListSignature(a), getLureListSignature(aClone));
    assert.notEqual(getLureListSignature(a), getLureListSignature(reordered));
    assert.notEqual(getLureListSignature(a), getLureListSignature(filtered));
  });
});
