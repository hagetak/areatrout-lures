/**
 * 記事・ルアー/製品詳細・PR コメントでの修正に「出してはいけない語」（書き手のペルソナ名・ブログ名・URL など）。
 * 語そのものはコードに書かない（公開リポジトリでもつながりが分からないようにするため）。次の2か所から読む:
 *   1. 書き手のペルソナ（doc/writing/persona.md、無ければ Secret WRITING_PERSONA）の `<!-- 秘匿: 語1, 語2 -->` の行
 *   2. 環境変数 ARTICLE_FORBIDDEN_TERMS（カンマ区切り。GitHub Actions では Secret から渡す）
 * 見つかったら、生成は書き直し、修正は書き出さず、ビルドは止める。ログやコメントには語そのものを出さない。
 */
import fs from 'node:fs';
import path from 'node:path';

const SECRET_LINE = /<!--\s*秘匿[:：]\s*([^>]*?)\s*-->/g;

export function parseSecretTerms(personaText: string, envValue = ''): string[] {
  const terms: string[] = [];
  for (const m of personaText.matchAll(SECRET_LINE)) terms.push(...m[1].split(/[,、]/));
  terms.push(...envValue.split(/[,、\n]/));
  return [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2))];
}

let cache: string[] | null = null;

export function secretTerms(): string[] {
  if (cache) return cache;
  const file = path.join(process.cwd(), 'doc', 'writing', 'persona.md');
  const persona = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : process.env.WRITING_PERSONA ?? '';
  cache = parseSecretTerms(persona, process.env.ARTICLE_FORBIDDEN_TERMS ?? '');
  return cache;
}

/** text に含まれる秘匿語（大文字小文字・全角半角の違いは無視）。terms を省くと secretTerms() を使う */
export function findSecretTerms(text: string, terms: string[] = secretTerms()): string[] {
  const norm = (s: string) => s.normalize('NFKC').toLowerCase();
  const t = norm(text);
  return terms.filter((term) => t.includes(norm(term)));
}

/** AI に渡す禁止の指示（プロンプトの中だけで使い、ログには出さない） */
export function secretTermsInstruction(terms: string[] = secretTerms()): string {
  const base =
    '- 書き手は名乗らない。書き手の名前（ペルソナ名）・ブログ名・ブログや SNS の URL・アカウント名は、本文・タイトル・説明・FAQ・タグのどこにも書かない（秘匿）。';
  return terms.length ? `${base}\n- 特に次の語は一文字も出さない: ${terms.join('、')}` : base;
}
