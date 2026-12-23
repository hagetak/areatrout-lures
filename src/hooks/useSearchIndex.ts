'use client';

import { useSyncExternalStore, useCallback } from 'react';
import type { SearchItem } from '@/lib/types';

export type SearchIndexStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface UseSearchIndexResult {
  items: SearchItem[];
  status: SearchIndexStatus;
  load: () => void;
}

interface SearchIndexSnapshot {
  items: SearchItem[];
  status: SearchIndexStatus;
}

let cachedPromise: Promise<SearchItem[]> | null = null;
let cachedSnapshot: SearchIndexSnapshot = {
  items: [],
  status: 'idle',
};
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot(): SearchIndexSnapshot {
  return cachedSnapshot;
}

async function fetchSearchIndex(): Promise<SearchItem[]> {
  const response = await fetch('/search-index.json');
  if (!response.ok) {
    throw new Error(`Failed to fetch search index: HTTP ${response.status}`);
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('Search index response is not an array');
  }
  return data as SearchItem[];
}

export function loadSearchIndex(): Promise<SearchItem[]> {
  if (cachedPromise) {
    return cachedPromise;
  }

  cachedSnapshot = { items: cachedSnapshot.items, status: 'loading' };
  notify();

  cachedPromise = fetchSearchIndex()
    .then((items) => {
      cachedSnapshot = { items, status: 'ready' };
      notify();
      return items;
    })
    .catch((error) => {
      console.error('Failed to load search index:', error);
      cachedSnapshot = { items: [], status: 'error' };
      notify();
      return [];
    });

  return cachedPromise;
}

/**
 * For test execution to reset module-level cache state.
 */
export function __resetSearchIndexCacheForTesting(): void {
  cachedPromise = null;
  cachedSnapshot = { items: [], status: 'idle' };
  listeners.clear();
}

export function useSearchIndex(): UseSearchIndexResult {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const load = useCallback(() => {
    void loadSearchIndex();
  }, []);

  return {
    items: snapshot.items,
    status: snapshot.status,
    load,
  };
}
