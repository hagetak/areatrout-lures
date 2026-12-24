'use client';

import { useEffect } from 'react';
import {
  classifyOutboundLink,
  findLureSlugNear,
  getLureSlugFromPath,
  getPageType,
  sendOutboundClick,
} from '@/lib/analytics';

/**
 * 購入リンク・公式リンクのクリックを、計測ツールが入っていれば送る。
 * クリックを止めたり、リンク先を書き換えたりはしない。
 */
export function AnalyticsListener() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const linkType = classifyOutboundLink(anchor.href, window.location.origin);
      if (!linkType) return;
      const pathname = window.location.pathname;
      const lureSlug = getLureSlugFromPath(pathname) ?? findLureSlugNear(anchor) ?? '';
      sendOutboundClick(
        { link_type: linkType, lure_slug: lureSlug, page_type: getPageType(pathname) },
        window as unknown as Parameters<typeof sendOutboundClick>[1]
      );
    };
    document.addEventListener('click', onClick, { capture: true });
    // 中クリック（新しいタブで開く）も数える
    document.addEventListener('auxclick', onClick, { capture: true });
    return () => {
      document.removeEventListener('click', onClick, { capture: true });
      document.removeEventListener('auxclick', onClick, { capture: true });
    };
  }, []);
  return null;
}
