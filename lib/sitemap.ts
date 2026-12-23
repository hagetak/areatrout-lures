/**
 * 有効な日付文字列であれば Date オブジェクトを返し、
 * 未定義・空・無効な値であれば undefined を返す。
 */
export function toValidDate(value?: string | null): Date | undefined {
  if (!value || typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  return date;
}
