'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { getJstDateKey, parseJstDateKey } from '../../lib/utils';

const SERVER_DATE_KEY = process.env.NEXT_PUBLIC_BUILD_DATE || getJstDateKey(new Date());

function subscribeToDateChanges(onStoreChange: () => void): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      onStoreChange();
    }
  };
  document.addEventListener('visibilitychange', handleVisibility);
  return () => {
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

function getClientDateKey(): string {
  return getJstDateKey(new Date());
}

function getServerDateKey(): string {
  return SERVER_DATE_KEY;
}

/**
 * Returns the current JST calendar date as a Date object in a hydration-safe way.
 * During SSR and initial hydration it matches the build date (NEXT_PUBLIC_BUILD_DATE),
 * and immediately switches to the visitor's live date on the client so dynamic tags
 * like '新作' stay accurate even on a statically exported site.
 */
export function useTodayDate(): Date {
  const dateKey = useSyncExternalStore(subscribeToDateChanges, getClientDateKey, getServerDateKey);
  return useMemo(() => parseJstDateKey(dateKey), [dateKey]);
}
