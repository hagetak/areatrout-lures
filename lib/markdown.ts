/**
 * 記事本文（content/articles/*.md）用の最小 Markdown パーサー（mousepad.tokyo から移植）。
 *
 * 生 HTML は一切解釈せず、React 要素として描画する前提のため XSS の余地がない
 * （外部ライブラリ＋dangerouslySetInnerHTML を使わないための自前実装）。
 * HTML コメント（<!-- ... -->）だけは本文から除外して描画しない。
 *
 * 対応記法:
 *   ## 見出し2 / ### 見出し3
 *   - 箇条書き
 *   段落（空行区切り。連続行は1段落として連結）
 *   **太字** / [リンク](https://... または /path/) / \ によるエスケープ
 *   埋め込み記法（行単独）:
 *     ::compare[slugA,slugB] (2〜4件。スペックの比較表)
 *     ::lure[slug] (1件。ルアーのカード)
 *     ::lures[slug1,slug2] (1〜6件。ルアーのカードの並び)
 */

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] };

export type Block =
  | { type: 'heading'; level: 2 | 3; children: Inline[] }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; items: Inline[][] }
  | { type: 'compare'; slugs: string[] }
  | { type: 'lure'; slug: string }
  | { type: 'lureGrid'; slugs: string[] };

const SAFE_HREF = /^(https?:\/\/[^\s]+|\/(?!\/)[^\s]*)$/;
const EMBED_DIRECTIVE = /^::(compare|lure|lures)\[([^\]]*)\]$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSafeHref(href: string): boolean {
  return SAFE_HREF.test(href);
}

/**
 * HTML コメント（<!-- ... -->、複数行含む）を除去する。
 * 閉じタグのない未完の `<!--` は誤って本文末尾まで消さないよう残す。
 */
export function stripHtmlComments(source: string): string {
  return source.replace(/<!--[\s\S]*?-->/g, '');
}

export function parseInline(rawSource: string): Inline[] {
  const source = stripHtmlComments(rawSource);
  const out: Inline[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer) out.push({ type: 'text', value: buffer });
    buffer = '';
  };

  let i = 0;
  while (i < source.length) {
    const ch = source[i];

    if (ch === '\\' && i + 1 < source.length) {
      buffer += source[i + 1];
      i += 2;
      continue;
    }

    if (ch === '*' && source[i + 1] === '*') {
      const end = findUnescaped(source, '**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: 'strong', children: parseInline(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    if (ch === '[') {
      const close = findUnescaped(source, '](', i + 1);
      if (close > i) {
        const urlEnd = source.indexOf(')', close + 2);
        const href = urlEnd > 0 ? source.slice(close + 2, urlEnd).trim() : '';
        if (urlEnd > 0 && isSafeHref(href)) {
          flush();
          out.push({ type: 'link', href, children: parseInline(source.slice(i + 1, close)) });
          i = urlEnd + 1;
          continue;
        }
      }
    }

    buffer += ch;
    i += 1;
  }
  flush();
  return out;
}

function findUnescaped(source: string, token: string, from: number): number {
  for (let i = from; i <= source.length - token.length; i++) {
    if (source[i] === '\\') {
      i++;
      continue;
    }
    if (source.startsWith(token, i)) return i;
  }
  return -1;
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = stripHtmlComments(source.replace(/\r\n?/g, '\n')).split('\n');
  let paragraph: string[] = [];
  let list: Inline[][] | null = null;

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', children: parseInline(paragraph.join('')) });
    paragraph = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: 'list', items: list });
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = /^(#{2,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'heading', level: heading[1].length as 2 | 3, children: parseInline(heading[2]) });
      continue;
    }

    const item = /^-\s+(.+)$/.exec(line);
    if (item) {
      flushParagraph();
      (list ??= []).push(parseInline(item[1]));
      continue;
    }

    const embedMatch = EMBED_DIRECTIVE.exec(line);
    if (embedMatch) {
      const kind = embedMatch[1];
      const rawArgs = embedMatch[2];
      const slugs = rawArgs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const allValid = slugs.length > 0 && slugs.every((s) => SLUG_PATTERN.test(s));

      if (allValid) {
        if (kind === 'compare' && slugs.length >= 2 && slugs.length <= 4) {
          flushParagraph();
          flushList();
          blocks.push({ type: 'compare', slugs });
          continue;
        }
        if (kind === 'lure' && slugs.length === 1) {
          flushParagraph();
          flushList();
          blocks.push({ type: 'lure', slug: slugs[0] });
          continue;
        }
        if (kind === 'lures' && slugs.length >= 1 && slugs.length <= 6) {
          flushParagraph();
          flushList();
          blocks.push({ type: 'lureGrid', slugs });
          continue;
        }
      }
    }

    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}

export function inlineToText(inlines: Inline[]): string {
  return inlines.map((n) => (n.type === 'text' ? n.value : inlineToText(n.children))).join('');
}

/** Markdown のテキストとして安全に埋め込めるようエスケープする（移行・生成スクリプト用） */
export function escapeMarkdownText(text: string): string {
  return text
    .replace(/[\\*[\]]/g, (c) => `\\${c}`)
    .replace(/^(#|-\s)/, (m) => `\\${m}`);
}

export interface FaqEntry {
  question: string;
  answer: string;
}

const FAQ_HEADING = /よくある質問|FAQ/i;

/**
 * 「よくある質問」見出し（h2）配下の `### Q: 質問` + 続く段落（`A: 回答`）を抽出する。
 * FAQPage 構造化データと本文表示を同じソースから作るため。
 */
export function extractFaqs(blocks: Block[]): FaqEntry[] {
  const faqs: FaqEntry[] = [];
  let inFaq = false;
  let current: { question: string; answer: string[] } | null = null;

  const flush = () => {
    if (current && current.answer.length) {
      faqs.push({ question: current.question, answer: current.answer.join('\n') });
    }
    current = null;
  };

  for (const block of blocks) {
    if (block.type === 'heading' && block.level === 2) {
      flush();
      inFaq = FAQ_HEADING.test(inlineToText(block.children));
      continue;
    }
    if (!inFaq) continue;
    if (block.type === 'heading' && block.level === 3) {
      flush();
      current = { question: inlineToText(block.children).replace(/^Q[:：]\s*/, ''), answer: [] };
      continue;
    }
    if (block.type === 'paragraph' && current) {
      current.answer.push(inlineToText(block.children).replace(/^A[:：]\s*/, ''));
    }
  }
  flush();
  return faqs;
}

export function isFaqHeading(text: string): boolean {
  return FAQ_HEADING.test(text);
}

/**
 * Markdown ブロックから埋め込み記法（compare, lure, lureGrid）で
 * 指定されたルアー slug の一覧（重複排除）を抽出する。
 */
export function extractEmbedSlugs(blocks: Block[]): string[] {
  const set = new Set<string>();
  for (const block of blocks) {
    switch (block.type) {
      case 'compare':
      case 'lureGrid':
        for (const s of block.slugs) set.add(s);
        break;
      case 'lure':
        set.add(block.slug);
        break;
    }
  }
  return Array.from(set);
}


