import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EXTERNAL_LINK_REL, AFFILIATE_LINK_REL } from './affiliate';
import { serializeJsonLd } from './jsonld';

const ROOT = process.cwd();
const rel = (p: string) => path.relative(ROOT, p);

const listSourceFiles = (dir: string): string[] => {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listSourceFiles(fullPath));
    else if (/\.(tsx|jsx|ts|js)$/.test(entry.name) && !entry.name.includes('.test.')) files.push(fullPath);
  }
  return files;
};

/** 画面に出るコード（ページ・コンポーネント・フック） */
const UI_FILES = ['app', 'src'].flatMap((d) => listSourceFiles(path.resolve(ROOT, d)));
/** 画面に出るコードとライブラリ */
const RUNTIME_FILES = [...UI_FILES, ...listSourceFiles(path.resolve(ROOT, 'lib'))];

describe('セキュリティ点検: 設定', () => {
  test('rel 属性の定数が安全な値である', () => {
    assert.equal(EXTERNAL_LINK_REL, 'noopener noreferrer');
    assert.equal(AFFILIATE_LINK_REL, 'noopener noreferrer sponsored');
  });

  test('next.config.js で poweredByHeader が無効化されている', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const config = require(path.resolve(ROOT, 'next.config.js'));
    assert.equal(config.poweredByHeader, false);
  });
});

describe('セキュリティ点検: 外部リンクの rel 属性', () => {
  test('全ページ・コンポーネントの target="_blank" に noopener noreferrer があり、アフィリエイトリンクには sponsored もある', () => {
    assert.ok(UI_FILES.length > 0, '検証対象のソースファイルが存在すること');
    const issues: string[] = [];

    for (const filePath of UI_FILES) {
      const content = fs.readFileSync(filePath, 'utf-8');
      // JSX タグ単位で target="_blank" を含む要素を抽出（複数行にまたがるタグに対応）
      const tagRegex = /<([A-Za-z0-9_.]+)\b[^>]*?target=["']_blank["'][^>]*?>/gs;
      let match: RegExpExecArray | null;

      while ((match = tagRegex.exec(content)) !== null) {
        const tag = match[0];
        const where = `${rel(filePath)}: ${tag.replace(/\s+/g, ' ').slice(0, 100)}`;

        const hasRel = /\brel=["'][^"']+["']/.test(tag) || /\brel=\{[^}]+\}/.test(tag);
        if (!hasRel) {
          issues.push(`rel 属性が未指定: ${where}`);
          continue;
        }

        const literal = /\brel=["']([^"']*)["']/.exec(tag)?.[1].split(/\s+/) ?? [];
        const usesConstant = tag.includes('EXTERNAL_LINK_REL') || tag.includes('AFFILIATE_LINK_REL');
        if (!usesConstant && !(literal.includes('noopener') && literal.includes('noreferrer'))) {
          issues.push(`rel に noopener / noreferrer が不足: ${where}`);
        }

        const isAffiliate =
          /href=\{?\s*(?:amazonLink|rakutenLink|primaryAmazonUrl|primaryRakutenUrl|amzUrl|rakUrl)\b/.test(tag) ||
          /href=["'{][^>]*?(?:amazon\.co\.jp|amzn\.|rakuten\.co\.jp)/.test(tag);
        if (isAffiliate && !tag.includes('AFFILIATE_LINK_REL') && !literal.includes('sponsored')) {
          issues.push(`アフィリエイトリンクの rel に sponsored が不足: ${where}`);
        }
      }
    }

    assert.deepEqual(issues, [], `外部リンクの rel 属性に不備があります:\n${issues.join('\n')}`);
  });
});

describe('セキュリティ点検: JSON-LD と HTML の埋め込み', () => {
  test('serializeJsonLd は script 要素を抜けられる文字をすべてエスケープする', () => {
    const out = serializeJsonLd({
      name: '</script><script>alert(1)</script>',
      amp: 'A & B',
      lineSep: 'a b c',
    });
    for (const raw of ['<', '>', '&', ' ', ' ']) {
      assert.equal(out.includes(raw), false, `エスケープされていない文字: ${JSON.stringify(raw)}`);
    }
    // エスケープしても JSON としての中身は変わらない
    assert.deepEqual(JSON.parse(out), {
      name: '</script><script>alert(1)</script>',
      amp: 'A & B',
      lineSep: 'a b c',
    });
  });

  test('dangerouslySetInnerHTML は JsonLd コンポーネントだけで、serializeJsonLd を通している', () => {
    const users = UI_FILES.filter((f) => fs.readFileSync(f, 'utf-8').includes('dangerouslySetInnerHTML'));
    assert.deepEqual(users.map(rel), [path.join('src', 'components', 'JsonLd.tsx')]);

    const jsonLd = fs.readFileSync(users[0], 'utf-8');
    for (const m of jsonLd.matchAll(/dangerouslySetInnerHTML=\{\{\s*__html:\s*([^}]+)\}\}/g)) {
      assert.match(m[1], /^serializeJsonLd\(/, `serializeJsonLd を通さずに埋め込んでいる: ${m[0]}`);
    }
  });

  test('innerHTML・outerHTML・document.write・eval・new Function を使っていない', () => {
    const dangerous = /\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\(|document\.write\(|\beval\(|new Function\(/;
    const issues = RUNTIME_FILES.flatMap((f) =>
      fs
        .readFileSync(f, 'utf-8')
        .split('\n')
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => dangerous.test(line))
        .map(({ line, i }) => `${rel(f)}:${i + 1}: ${line.trim()}`)
    );
    assert.deepEqual(issues, [], `危険な HTML 操作・コード実行があります:\n${issues.join('\n')}`);
  });
});
