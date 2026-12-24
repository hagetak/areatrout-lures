/**
 * 購入リンク・公式リンクのクリックを、計測ツールが入っていればイベントとして送る。
 * 入っていなければ何もしない（リンク自体の動きは変えない）。
 *
 * イベント名: outbound_click
 * パラメータ:
 *   - link_type: 'amazon' | 'rakuten' | 'official'
 *   - lure_slug: ルアーの slug（分からなければ空文字）
 *   - page_type: 'lure' | 'lure_list' | 'brand' | 'diagnosis' | 'box' | 'article' | 'scenario' | 'spoon_weights' | 'glossary' | 'starter' | 'top' | 'other'
 * 個人を特定する情報は送らない（URL のクエリも送らない）。
 */

export const OUTBOUND_CLICK_EVENT = 'outbound_click';

export type OutboundLinkType = 'amazon' | 'rakuten' | 'official';
export type PageType =
  | 'lure'
  | 'lure_list'
  | 'brand'
  | 'diagnosis'
  | 'box'
  | 'article'
  | 'scenario'
  | 'spoon_weights'
  | 'glossary'
  | 'starter'
  | 'top'
  | 'other';

export interface OutboundClickParams {
  link_type: OutboundLinkType;
  lure_slug: string;
  page_type: PageType;
}

/** 外部リンクの種類を判定する。同じサイト内・http(s) 以外のリンクは null */
export function classifyOutboundLink(href: string, currentOrigin: string): OutboundLinkType | null {
  let url: URL;
  try {
    url = new URL(href, currentOrigin);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.origin === currentOrigin) return null;
  const host = url.hostname.toLowerCase();
  if (/(^|\.)amazon\.(co\.jp|com|jp)$/.test(host) || /(^|\.)amzn\.(to|asia)$/.test(host)) return 'amazon';
  if (/(^|\.)rakuten\.(co\.jp|com)$/.test(host)) return 'rakuten';
  return 'official';
}

/** パスからページの種類を決める */
export function getPageType(pathname: string): PageType {
  const p = pathname.endsWith('/') ? pathname : `${pathname}/`;
  if (p === '/') return 'top';
  if (p === '/lures/' || p === '/lures/new/') return 'lure_list';
  if (/^\/lures\/[^/]+\/$/.test(p)) return 'lure';
  if (p.startsWith('/brands/')) return 'brand';
  if (p.startsWith('/diagnosis/')) return 'diagnosis';
  if (p.startsWith('/box/')) return 'box';
  if (p.startsWith('/articles/')) return 'article';
  if (p.startsWith('/scenarios/')) return 'scenario';
  if (p.startsWith('/spoons/weights/')) return 'spoon_weights';
  if (p.startsWith('/glossary/')) return 'glossary';
  if (p.startsWith('/starter/')) return 'starter';
  return 'other';
}

/** パスがルアー詳細ならその slug を返す */
export function getLureSlugFromPath(pathname: string): string | null {
  const m = /^\/lures\/([^/]+)\/?$/.exec(pathname);
  if (!m || m[1] === 'new') return null;
  return decodeURIComponent(m[1]);
}

type AnalyticsWindow = {
  gtag?: (command: 'event', name: string, params: Record<string, string>) => void;
  dataLayer?: Array<Record<string, unknown>>;
  zaraz?: { track?: (name: string, params: Record<string, string>) => void };
};

/**
 * 入っている計測ツールにイベントを送る。送れたツールの数を返す（0 なら何もしていない）。
 * どれかが例外を投げても、ほかのツールとリンクの動きには影響させない。
 */
export function sendOutboundClick(params: OutboundClickParams, win: AnalyticsWindow | undefined): number {
  if (!win) return 0;
  const payload: Record<string, string> = { ...params };
  let sent = 0;
  const attempt = (fn: () => void) => {
    try {
      fn();
      sent++;
    } catch {
      // 計測の失敗でリンクを止めない
    }
  };
  if (typeof win.gtag === 'function') attempt(() => win.gtag!('event', OUTBOUND_CLICK_EVENT, payload));
  else if (Array.isArray(win.dataLayer)) attempt(() => win.dataLayer!.push({ event: OUTBOUND_CLICK_EVENT, ...payload }));
  if (typeof win.zaraz?.track === 'function') attempt(() => win.zaraz!.track!(OUTBOUND_CLICK_EVENT, payload));
  return sent;
}

/**
 * クリックされたリンクが一覧のカードの中にあるとき、同じカードの詳細ページへのリンクから slug を探す。
 * 見つからなければ null。
 */
export function findLureSlugNear(anchor: Element, maxDepth = 8): string | null {
  let node: Element | null = anchor.parentElement;
  for (let depth = 0; node && depth < maxDepth; depth++, node = node.parentElement) {
    const links = node.querySelectorAll('a[href]');
    for (const link of Array.from(links)) {
      const href = link.getAttribute('href') || '';
      const slug = getLureSlugFromPath(href.split(/[?#]/)[0]);
      if (slug) return slug;
    }
  }
  return null;
}
