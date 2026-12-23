import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadSearchIndex, __resetSearchIndexCacheForTesting } from './useSearchIndex';
import type { SearchItem } from '@/lib/types';

describe('loadSearchIndex', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    __resetSearchIndexCacheForTesting();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    __resetSearchIndexCacheForTesting();
  });

  it('fetches /search-index.json and returns items when response is valid', async () => {
    const mockItems: SearchItem[] = [
      {
        id: 'brand-smith',
        type: 'brand',
        title: 'SMITH',
        slug: 'smith',
        url: '/brands/smith/',
        keywords: ['smith', 'スミス'],
      },
    ];

    let fetchCount = 0;
    globalThis.fetch = (async (url: string | URL | Request) => {
      fetchCount++;
      assert.equal(url, '/search-index.json');
      return {
        ok: true,
        status: 200,
        json: async () => mockItems,
      } as Response;
    }) as typeof fetch;

    const items = await loadSearchIndex();
    assert.deepEqual(items, mockItems);
    assert.equal(fetchCount, 1);

    // Call again to verify module-level caching (no second fetch)
    const itemsSecond = await loadSearchIndex();
    assert.deepEqual(itemsSecond, mockItems);
    assert.equal(fetchCount, 1);
  });

  it('sets status to error and returns empty array if response is not an array', async () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      globalThis.fetch = (async () => {
        return {
          ok: true,
          status: 200,
          json: async () => ({ error: 'not an array' }),
        } as Response;
      }) as typeof fetch;

      const items = await loadSearchIndex();
      assert.deepEqual(items, []);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('sets status to error and returns empty array if fetch fails (HTTP error)', async () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      globalThis.fetch = (async () => {
        return {
          ok: false,
          status: 500,
          json: async () => ({}),
        } as Response;
      }) as typeof fetch;

      const items = await loadSearchIndex();
      assert.deepEqual(items, []);
    } finally {
      console.error = originalConsoleError;
    }
  });

  it('sets status to error and returns empty array if fetch rejects', async () => {
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      globalThis.fetch = (async () => {
        throw new Error('Network failure');
      }) as typeof fetch;

      const items = await loadSearchIndex();
      assert.deepEqual(items, []);
    } finally {
      console.error = originalConsoleError;
    }
  });
});
