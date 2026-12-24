export type QualityLevel = 'error' | 'warn';

export interface QualityIssue {
  level: QualityLevel;
  message: string;
}

export interface QualityArticle {
  slug: string;
  title?: string;
  draft?: boolean;
  relatedLures?: string[];
  body?: string;
  raw?: string;
  content?: string;
}

/**
 * Markdown 本文から見出しや記法行を除外し、本文プレーンテキストを抽出して連結する。
 */
export function extractBodyText(input: string | QualityArticle): string {
  let source = '';
  if (typeof input === 'string') {
    source = input;
  } else if (typeof input === 'object' && input !== null) {
    if (typeof input.body === 'string') {
      source = input.body;
    } else if (typeof input.raw === 'string') {
      source = input.raw;
    } else if (typeof input.content === 'string') {
      source = input.content;
    }
  }

  // frontmatter が含まれている場合は除去
  source = source.replace(/^---[\s\S]*?---\s*/, '');

  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const result: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    // 空行はスキップ
    if (!trimmed) continue;

    // 見出し行（#〜######）はスキップ
    if (/^#{1,6}\s/.test(trimmed)) continue;

    // HTML コメント行（<!-- ...）はスキップ
    if (/^<!--/.test(trimmed)) continue;

    // 水平線・区切り線（---, ***, ___）はスキップ
    if (/^(?:---|\*\*\*|___)\s*$/.test(trimmed)) continue;

    // 表の区切り行（|---|---| など）はスキップ
    if (/^\|?[\s\-:|]+\|?\s*$/.test(trimmed)) continue;

    // コードブロック境界（``` など）はスキップ
    if (/^```/.test(trimmed)) continue;

    // リストの行頭記号（- , * , + , 1. など）や引用記号（> ）を除去
    let line = trimmed
      .replace(/^[-*+]\s+/, '')
      .replace(/^\d+\.\s+/, '')
      .replace(/^>\s+/, '');

    // インライン記法を除去してプレーンテキスト化
    line = line
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/\\([*#[\]`_~\\-])/g, '$1');

    const clean = line.trim();
    if (clean) {
      result.push(clean);
    }
  }

  return result.join('');
}

/**
 * 見出し・記法行を除いた本文の文字数を返す。
 */
export function textLength(article: string | QualityArticle): number {
  return extractBodyText(article).length;
}

/**
 * 文字列から空白文字を除いた文字 3-gram の集合を生成する。
 */
export function getCharacter3Grams(text: string): Set<string> {
  const normalized = text.replace(/\s+/g, '');
  const grams = new Set<string>();
  if (normalized.length < 3) {
    if (normalized.length > 0) {
      grams.add(normalized);
    }
    return grams;
  }
  for (let i = 0; i <= normalized.length - 3; i++) {
    grams.add(normalized.slice(i, i + 3));
  }
  return grams;
}

/**
 * 2つの記事（または本文文字列）の本文文字 3-gram の Jaccard 係数を計算する。
 */
export function similarity(a: string | QualityArticle, b: string | QualityArticle): number {
  const textA = extractBodyText(a);
  const textB = extractBodyText(b);
  const gramsA = getCharacter3Grams(textA);
  const gramsB = getCharacter3Grams(textB);

  if (gramsA.size === 0 && gramsB.size === 0) return 0;

  let intersection = 0;
  for (const g of gramsA) {
    if (gramsB.has(g)) {
      intersection++;
    }
  }
  const union = gramsA.size + gramsB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * 本文に含まれる h2 見出し（##）の数をカウントする。
 */
export function countH2Headings(input: string | QualityArticle): number {
  let source = '';
  if (typeof input === 'string') {
    source = input;
  } else if (typeof input === 'object' && input !== null) {
    source = input.body ?? input.raw ?? input.content ?? '';
  }
  source = source.replace(/^---[\s\S]*?---\s*/, '');
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  return lines.filter((l) => /^##\s+.+$/.test(l.trim())).length;
}

function hasFirstHandExperienceComment(input: string | QualityArticle): boolean {
  let source = '';
  if (typeof input === 'string') {
    source = input;
  } else if (typeof input === 'object' && input !== null) {
    source = input.raw ?? input.body ?? input.content ?? '';
  }
  return source.includes('<!-- 一次体験');
}

function isSameProductSet(a: string[] = [], b: string[] = []): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const p of setA) {
    if (!setB.has(p)) return false;
  }
  return true;
}

/**
 * 記事の品質チェックを行う。
 * 次の基準で { level, message }[] を返す:
 * - 本文 1,500 字未満 → error、2,000 字未満 → warn
 * - 既存の公開記事との similarity ≥ 0.35 → error、≥ 0.25 → warn（相手の slug を出す）
 * - relatedLures が同じ集合の記事がある → error
 * - 一次体験の目印コメント（<!-- 一次体験）が残ったまま draft: false → error
 * - 見出し（##）が3つ未満 → warn
 */
export function checkQuality(
  article: QualityArticle,
  others: QualityArticle[] = []
): QualityIssue[] {
  const issues: QualityIssue[] = [];

  // 1. 本文文字数
  const len = textLength(article);
  if (len < 1500) {
    issues.push({
      level: 'error',
      message: `本文が1,500字未満です（現在: ${len}字）`,
    });
  } else if (len < 2000) {
    issues.push({
      level: 'warn',
      message: `本文が2,000字未満です（現在: ${len}字）`,
    });
  }

  // 2. 見出し（##）の数
  const h2Count = countH2Headings(article);
  if (h2Count < 3) {
    issues.push({
      level: 'warn',
      message: `見出し（##）が3つ未満です（現在: ${h2Count}個）`,
    });
  }

  // 3. 一次体験の目印コメント（draft: false の場合のみ error）
  const isDraft = article.draft === true;
  if (!isDraft && hasFirstHandExperienceComment(article)) {
    issues.push({
      level: 'error',
      message: '一次体験の目印コメント（<!-- 一次体験）が残ったまま draft: false で公開されています',
    });
  }

  // 4 & 5. 既存記事との比較
  const articleProducts = article.relatedLures ?? [];

  for (const other of others) {
    if (other.slug === article.slug) continue;

    // relatedLures が同じ集合の記事がある → error
    const otherProducts = other.relatedLures ?? [];
    if (isSameProductSet(articleProducts, otherProducts)) {
      issues.push({
        level: 'error',
        message: `既存記事 "${other.slug}" と relatedLures の集合が一致しています`,
      });
    }

    // 既存の公開記事との similarity ≥ 0.35 → error、≥ 0.25 → warn（相手の slug を出す）
    const otherIsDraft = other.draft === true;
    if (!otherIsDraft) {
      const sim = similarity(article, other);
      if (sim >= 0.35) {
        issues.push({
          level: 'error',
          message: `既存記事 "${other.slug}" との類似度が高すぎます (${sim.toFixed(2)} ≥ 0.35)`,
        });
      } else if (sim >= 0.25) {
        issues.push({
          level: 'warn',
          message: `既存記事 "${other.slug}" との類似度が高めです (${sim.toFixed(2)} ≥ 0.25)`,
        });
      }
    }
  }

  return issues;
}
