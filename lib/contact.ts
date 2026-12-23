/**
 * Google フォームの URL を埋め込み用（embedded=true）に正規化する。
 * docs.google.com/forms 以外の URL や不正な値は null を返し、フォームを表示しない。
 */
export function toEmbeddableFormUrl(raw: string | undefined): { openUrl: string; embedUrl: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || !url.pathname.startsWith('/forms/')) {
    return null;
  }
  url.hash = '';
  url.searchParams.delete('usp');
  url.searchParams.delete('embedded');
  const openUrl = url.toString();
  url.searchParams.set('embedded', 'true');
  return { openUrl, embedUrl: url.toString() };
}
