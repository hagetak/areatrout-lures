export const ITEMS_PER_PAGE_OPTIONS = [25, 50, 100] as const;

export type ItemsPerPageOption = (typeof ITEMS_PER_PAGE_OPTIONS)[number];

export const DEFAULT_ITEMS_PER_PAGE: ItemsPerPageOption = 25;

export const PAGE_QUERY_PARAM = 'page';
export const PER_PAGE_QUERY_PARAM = 'perPage';

export interface PaginationState {
  page: number;
  perPage: ItemsPerPageOption;
}

export interface PaginationSlice<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  startCount: number;
  endCount: number;
}

export interface LocationLike {
  pathname: string;
  search: string;
  hash?: string;
}

export interface HistoryLike {
  pushState: (data: unknown, unused: string, url?: string | URL | null) => void;
  replaceState: (data: unknown, unused: string, url?: string | URL | null) => void;
}

export interface SearchParamsLike {
  get(name: string): string | null;
}

export function isValidItemsPerPage(value: number): value is ItemsPerPageOption {
  return (ITEMS_PER_PAGE_OPTIONS as readonly number[]).includes(value);
}

/**
 * URL クエリパラメータ `page` を正の整数として安全にパースする。
 * 不正値（0以下・小数・非数値・空文字等）は 1 にフォールバックする。
 */
export function parsePageParam(raw: string | null | undefined): number {
  if (typeof raw !== 'string') return 1;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return 1;
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

/**
 * URL クエリパラメータ `perPage` を許可された表示件数（25 / 50 / 100）としてパースする。
 * 未指定・不正値は fallback（既定 25）を返す。
 */
export function parsePerPageParam(
  raw: string | null | undefined,
  fallback: ItemsPerPageOption = DEFAULT_ITEMS_PER_PAGE
): ItemsPerPageOption {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const parsed = Number(trimmed);
  return isValidItemsPerPage(parsed) ? parsed : fallback;
}

/**
 * SearchParams からページ番号と表示件数を読み取る。
 */
export function readPaginationFromSearchParams(
  params: SearchParamsLike | null | undefined,
  defaultPerPage: ItemsPerPageOption = DEFAULT_ITEMS_PER_PAGE
): PaginationState {
  if (!params) {
    return { page: 1, perPage: defaultPerPage };
  }
  return {
    page: parsePageParam(params.get(PAGE_QUERY_PARAM)),
    perPage: parsePerPageParam(params.get(PER_PAGE_QUERY_PARAM), defaultPerPage),
  };
}

export function getTotalPages(totalItems: number, perPage: number): number {
  if (totalItems <= 0 || perPage <= 0) return 0;
  return Math.ceil(totalItems / perPage);
}

export function clampPage(page: number, totalPages: number): number {
  if (totalPages <= 1) return 1;
  if (!Number.isFinite(page)) return 1;
  const normalized = Math.trunc(page);
  if (normalized < 1) return 1;
  if (normalized > totalPages) return totalPages;
  return normalized;
}

/**
 * 配列を指定ページ・1ページあたり件数で切り出し、表示用メタ情報とあわせて返す。
 * ページ番号が範囲外の場合は [1, totalPages] に自動で丸める。
 */
export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  perPage: number
): PaginationSlice<T> {
  const safePerPage = perPage > 0 ? Math.trunc(perPage) : DEFAULT_ITEMS_PER_PAGE;
  const totalItems = items.length;
  const totalPages = getTotalPages(totalItems, safePerPage);
  const page = clampPage(requestedPage, totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      page: 1,
      totalPages: 0,
      totalItems: 0,
      startIndex: 0,
      endIndex: 0,
      startCount: 0,
      endCount: 0,
    };
  }

  const startIndex = (page - 1) * safePerPage;
  const endIndex = Math.min(startIndex + safePerPage, totalItems);

  return {
    items: items.slice(startIndex, endIndex),
    page,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    startCount: startIndex + 1,
    endCount: endIndex,
  };
}

/**
 * 既存のクエリパラメータ・ハッシュを保持したまま、page / perPage を反映した URL を組み立てる。
 * 既定値（page=1, perPage=defaultPerPage）は URL を簡潔に保つためクエリから省略する。
 */
export function buildPaginationUrl(
  current: LocationLike,
  next: PaginationState,
  defaultPerPage: ItemsPerPageOption = DEFAULT_ITEMS_PER_PAGE
): string {
  const params = new URLSearchParams(current.search.startsWith('?') ? current.search.slice(1) : current.search);

  const normalizedPage = Number.isSafeInteger(next.page) && next.page > 1 ? next.page : 1;
  const normalizedPerPage = isValidItemsPerPage(next.perPage) ? next.perPage : defaultPerPage;

  if (normalizedPage > 1) {
    params.set(PAGE_QUERY_PARAM, String(normalizedPage));
  } else {
    params.delete(PAGE_QUERY_PARAM);
  }

  if (normalizedPerPage !== defaultPerPage) {
    params.set(PER_PAGE_QUERY_PARAM, String(normalizedPerPage));
  } else {
    params.delete(PER_PAGE_QUERY_PARAM);
  }

  const query = params.toString();
  const hash = current.hash ?? '';
  return `${current.pathname}${query ? `?${query}` : ''}${hash}`;
}

/**
 * ブラウザ履歴にページネーション URL を反映する（変更がない場合は履歴を積まない）。
 * テスト容易性のため history / location を注入可能にしている。
 */
export function updateBrowserPaginationUrl(
  next: PaginationState,
  mode: 'push' | 'replace',
  defaultPerPage: ItemsPerPageOption = DEFAULT_ITEMS_PER_PAGE,
  env?: { history?: HistoryLike; location?: LocationLike }
): string | null {
  const locationApi = env?.location ?? (typeof window !== 'undefined' ? window.location : undefined);
  const historyApi = env?.history ?? (typeof window !== 'undefined' ? window.history : undefined);
  if (!locationApi || !historyApi) return null;

  const currentUrl = `${locationApi.pathname}${locationApi.search}${locationApi.hash ?? ''}`;
  const nextUrl = buildPaginationUrl(locationApi, next, defaultPerPage);

  if (nextUrl === currentUrl) {
    return null;
  }

  if (mode === 'push') {
    historyApi.pushState(null, '', nextUrl);
  } else {
    historyApi.replaceState(null, '', nextUrl);
  }

  return nextUrl;
}

/**
 * ルアー配列の中身・並び順が変わったか判定するための署名を生成する。
 * 同一内容で配列参照だけ変わった場合（ハイドレーション時の日付更新等）にページが 1 へ戻らないようにする。
 */
export function getLureListSignature(lures: readonly { id: string }[]): string {
  return lures.map((l) => l.id).join('\0');
}
