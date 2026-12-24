import ownerData from '../data/owner.json';

/**
 * 管理人（サイト運営者）の実体験のタグ。
 * data/owner.json はオーナーだけが手で書く。AI やバッチは書き込まない（体験の捏造になるため）。
 *
 * 形: { "<ルアーの slug>": { "owned": true, "favorite": false, "comment": "ひとこと" } }
 */
export interface OwnerEntry {
  /** 管理人が持っている */
  owned?: boolean;
  /** 管理人の御用達（よく使う） */
  favorite?: boolean;
  /** 管理人のひとこと（プレーンテキスト） */
  comment?: string;
}

/** 一覧に渡す軽い形（ひとことは詳細ページだけで使う） */
export interface OwnerBadges {
  owned?: true;
  favorite?: true;
}

const MAX_COMMENT_LENGTH = 400;

/** 生の JSON を検査して、正しい形のものだけを残す */
export function parseOwnerData(raw: unknown): Record<string, OwnerEntry> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, OwnerEntry> = {};
  for (const [slug, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const v = value as Record<string, unknown>;
    const entry: OwnerEntry = {};
    if (v.owned === true) entry.owned = true;
    if (v.favorite === true) entry.favorite = true;
    if (typeof v.comment === 'string' && v.comment.trim()) {
      entry.comment = v.comment.trim().slice(0, MAX_COMMENT_LENGTH);
    }
    if (entry.owned || entry.favorite || entry.comment) result[slug] = entry;
  }
  return result;
}

const OWNER_ENTRIES = parseOwnerData(ownerData);

export function getOwnerEntry(slug: string, entries: Record<string, OwnerEntry> = OWNER_ENTRIES): OwnerEntry | undefined {
  return entries[slug];
}

/** 一覧のカード・絞り込み用のバッジだけを取り出す。何も無ければ undefined */
export function toOwnerBadges(entry: OwnerEntry | undefined): OwnerBadges | undefined {
  if (!entry) return undefined;
  const badges: OwnerBadges = {};
  if (entry.owned) badges.owned = true;
  if (entry.favorite) badges.favorite = true;
  return badges.owned || badges.favorite ? badges : undefined;
}

export const OWNER_OWNED_LABEL = '管理人所持';
export const OWNER_FAVORITE_LABEL = '管理人御用達';
