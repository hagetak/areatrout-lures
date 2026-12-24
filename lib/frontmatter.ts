/**
 * 記事用の最小 frontmatter パーサー（YAML ライブラリを入れないための限定サブセット）。
 *
 * ---
 * title: マウスパッドの選び方
 * publishedAt: 2026-12-10
 * draft: true
 * tags: [初心者, 選び方]
 * ---
 *
 * 対応する値: 文字列（"..." / '...' で囲んでもよい）、true / false、[a, b] 形式の文字列配列。
 */

export type FrontmatterValue = string | boolean | string[];

export interface ParsedDocument {
  data: Record<string, FrontmatterValue>;
  body: string;
}

const unquote = (v: string) => {
  const t = v.trim();
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) {
    return t.slice(1, -1);
  }
  return t;
};

function parseValue(raw: string): FrontmatterValue {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    return inner ? inner.split(',').map(unquote).filter(Boolean) : [];
  }
  return unquote(v);
}

export function parseFrontmatter(source: string): ParsedDocument {
  const text = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (!text.startsWith('---\n')) return { data: {}, body: text };
  const end = text.indexOf('\n---', 4);
  if (end < 0) throw new Error('frontmatter: closing --- not found');

  const data: Record<string, FrontmatterValue> = {};
  for (const line of text.slice(4, end).split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = /^([A-Za-z][A-Za-z0-9_]*):\s*(.*)$/.exec(line);
    if (!m) throw new Error(`frontmatter: invalid line "${line}"`);
    data[m[1]] = parseValue(m[2]);
  }
  const bodyStart = text.indexOf('\n', end + 4);
  return { data, body: bodyStart < 0 ? '' : text.slice(bodyStart + 1) };
}
