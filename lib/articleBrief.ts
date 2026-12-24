export type ArticleType = 'versus' | 'best-for' | 'category' | 'brand-guide' | 'monthly-new';

export type BriefSource = 'db' | 'search-console' | 'manual';

export interface ArticleBrief {
  slug: string; // 小文字英数字とハイフン（lib/articles.ts の SLUG と同じ規則）
  type: ArticleType;
  title: string; // 仮タイトル（32〜40字目安、20〜45字許容）
  targetQuery: string; // 主な検索語（例: "エリアトラウト スプーン 1g おすすめ"）
  intent: string; // 読者の状況を1文で
  lureSlugs: string[]; // 本文で扱うルアー（versus は2件、best-for は3〜6件）
  brandSlug?: string; // brand-guide のとき必須
  criteria?: Record<string, string | number | string[]>; // best-for の条件（例: { buoyancy: "heavy-sinking" }）
  month?: string; // monthly-new のとき必須（YYYY-MM）
  priority: number; // 0〜100
  sources: BriefSource[];
}

export const ARTICLE_TYPES: readonly ArticleType[] = [
  'versus',
  'best-for',
  'category',
  'brand-guide',
  'monthly-new',
] as const;

export const BRIEF_SOURCES: readonly BriefSource[] = ['db', 'search-console', 'manual'] as const;

export const ARTICLE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MONTH_REGEX = /^\d{4}-(?:0[1-9]|1[0-2])$/;

export const TITLE_MIN_LENGTH = 20;
export const TITLE_MAX_LENGTH = 45;

export const PRIORITY_MIN = 0;
export const PRIORITY_MAX = 100;

/**
 * 記事ブリーフ（ArticleBrief）の検証関数。
 * エラーメッセージの配列を返す（正常なら空配列）。
 */
export function validateBrief(
  b: unknown,
  known: { lures: Set<string>; brands: Set<string> }
): string[] {
  const errors: string[] = [];

  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    return ['brief must be an object'];
  }

  const brief = b as Record<string, unknown>;

  // 1. slug
  if (typeof brief.slug !== 'string' || !brief.slug) {
    errors.push('slug is required and must be a string');
  } else if (!ARTICLE_SLUG_REGEX.test(brief.slug)) {
    errors.push(`slug "${brief.slug}" must be lower-case kebab-case (letters, numbers, single hyphens)`);
  }

  // 2. type
  const isValidType =
    typeof brief.type === 'string' && (ARTICLE_TYPES as readonly string[]).includes(brief.type);
  if (!isValidType) {
    errors.push(`type must be one of: ${ARTICLE_TYPES.join(', ')}`);
  }

  // 3. title
  if (typeof brief.title !== 'string') {
    errors.push('title is required and must be a string');
  } else if (brief.title.length < TITLE_MIN_LENGTH || brief.title.length > TITLE_MAX_LENGTH) {
    errors.push(
      `title length must be between ${TITLE_MIN_LENGTH} and ${TITLE_MAX_LENGTH} characters (got ${brief.title.length})`
    );
  }

  // 4. targetQuery
  if (typeof brief.targetQuery !== 'string' || brief.targetQuery.trim() === '') {
    errors.push('targetQuery is required and must be a non-empty string');
  }

  // 5. intent
  if (typeof brief.intent !== 'string' || brief.intent.trim() === '') {
    errors.push('intent is required and must be a non-empty string');
  }

  // 6. priority
  if (
    typeof brief.priority !== 'number' ||
    Number.isNaN(brief.priority) ||
    brief.priority < PRIORITY_MIN ||
    brief.priority > PRIORITY_MAX
  ) {
    errors.push(`priority must be a number between ${PRIORITY_MIN} and ${PRIORITY_MAX} (got ${String(brief.priority)})`);
  }

  // 7. sources
  if (!Array.isArray(brief.sources)) {
    errors.push('sources is required and must be an array');
  } else if (brief.sources.length === 0) {
    errors.push('sources must contain at least one source');
  } else {
    for (const source of brief.sources) {
      if (typeof source !== 'string' || !(BRIEF_SOURCES as readonly string[]).includes(source)) {
        errors.push(`invalid source: "${String(source)}". Must be one of: ${BRIEF_SOURCES.join(', ')}`);
      }
    }
  }

  // 8. lureSlugs
  if (!Array.isArray(brief.lureSlugs)) {
    errors.push('lureSlugs is required and must be an array');
  } else {
    for (const slug of brief.lureSlugs) {
      if (typeof slug !== 'string') {
        errors.push(`lureSlugs must only contain strings (got ${typeof slug})`);
      } else if (!known.lures.has(slug)) {
        errors.push(`unknown lure slug: "${slug}"`);
      }
    }

    const uniqueSlugs = new Set(brief.lureSlugs);
    if (uniqueSlugs.size !== brief.lureSlugs.length) {
      errors.push('lureSlugs contains duplicate slugs');
    }

    if (brief.type === 'versus') {
      if (brief.lureSlugs.length !== 2) {
        errors.push(`type "versus" requires exactly 2 lureSlugs (got ${brief.lureSlugs.length})`);
      }
    } else if (brief.type === 'best-for') {
      if (brief.lureSlugs.length < 3 || brief.lureSlugs.length > 6) {
        errors.push(`type "best-for" requires between 3 and 6 lureSlugs (got ${brief.lureSlugs.length})`);
      }
    }
  }

  // 9. brandSlug
  if (brief.type === 'brand-guide') {
    if (typeof brief.brandSlug !== 'string' || !brief.brandSlug) {
      errors.push('brandSlug is required for type "brand-guide"');
    } else if (!known.brands.has(brief.brandSlug)) {
      errors.push(`unknown brand slug: "${brief.brandSlug}"`);
    }
  } else if (brief.brandSlug !== undefined) {
    if (typeof brief.brandSlug !== 'string') {
      errors.push('brandSlug must be a string');
    } else if (!known.brands.has(brief.brandSlug)) {
      errors.push(`unknown brand slug: "${brief.brandSlug}"`);
    }
  }

  // 10. month
  if (brief.type === 'monthly-new') {
    if (typeof brief.month !== 'string' || !brief.month) {
      errors.push('month is required for type "monthly-new"');
    } else if (!MONTH_REGEX.test(brief.month)) {
      errors.push(`month "${brief.month}" must be in YYYY-MM format`);
    }
  } else if (brief.month !== undefined) {
    if (typeof brief.month !== 'string' || !MONTH_REGEX.test(brief.month)) {
      errors.push(`month "${String(brief.month)}" must be in YYYY-MM format`);
    }
  }

  // 11. criteria
  if (brief.criteria !== undefined) {
    if (!brief.criteria || typeof brief.criteria !== 'object' || Array.isArray(brief.criteria)) {
      errors.push('criteria must be an object');
    } else {
      for (const [key, val] of Object.entries(brief.criteria)) {
        const isString = typeof val === 'string';
        const isNumber = typeof val === 'number' && !Number.isNaN(val);
        const isStringArray = Array.isArray(val) && val.every((item) => typeof item === 'string');
        if (!isString && !isNumber && !isStringArray) {
          errors.push(`criteria.${key} must be a string, number, or array of strings`);
        }
      }
    }
  }

  return errors;
}
