/**
 * 記事の品質ガード（重複・薄い記事の検出）CLI スクリプト。
 * content/articles/*.md の全記事について品質をチェックし、エラーがあれば非ゼロで終了する。
 *
 * 使い方:
 *   pnpm tsx scripts/articles/quality.ts
 */
import fs from 'fs';
import path from 'path';
import { parseFrontmatter } from '../../lib/frontmatter';
import {
  checkQuality,
  textLength,
  QualityArticle,
  QualityIssue,
} from '../../lib/articleQuality';

export interface ArticleQualityReport {
  article: QualityArticle;
  length: number;
  issues: QualityIssue[];
}

export function loadArticles(dirPath: string): QualityArticle[] {
  if (!fs.existsSync(dirPath)) {
    return [];
  }
  const files = fs.readdirSync(dirPath).filter((f) => f.endsWith('.md'));
  return files.map((file) => {
    const slug = file.slice(0, -3);
    const raw = fs.readFileSync(path.join(dirPath, file), 'utf8');
    const { data, body } = parseFrontmatter(raw);
    return {
      slug,
      title: typeof data.title === 'string' ? data.title : slug,
      draft: data.draft === true,
      relatedLures: Array.isArray(data.relatedLures) ? data.relatedLures : [],
      body,
      raw,
    };
  });
}

export function checkAllArticlesQuality(dirPath?: string): {
  reports: ArticleQualityReport[];
  errorCount: number;
  warnCount: number;
} {
  const targetDir = dirPath ?? path.join(process.cwd(), 'content', 'articles');
  const articles = loadArticles(targetDir);

  const reports: ArticleQualityReport[] = [];
  let errorCount = 0;
  let warnCount = 0;

  for (const article of articles) {
    const issues = checkQuality(article, articles);
    const length = textLength(article);
    for (const issue of issues) {
      if (issue.level === 'error') {
        errorCount++;
      } else {
        warnCount++;
      }
    }
    reports.push({ article, length, issues });
  }

  return { reports, errorCount, warnCount };
}

function run(): void {
  console.log('記事の品質チェックを開始します...');
  const { reports, errorCount, warnCount } = checkAllArticlesQuality();

  if (reports.length === 0) {
    console.log('記事が見つかりませんでした。');
    return;
  }

  for (const { article, length, issues } of reports) {
    const status = article.draft ? '[下書き]' : '[公開]';
    console.log(`\n- ${status} ${article.slug} (${length}字):`);

    if (issues.length === 0) {
      console.log('  問題なし');
      continue;
    }

    for (const issue of issues) {
      const tag = issue.level === 'error' ? '✖ [ERROR]' : '⚠ [WARN] ';
      console.log(`  ${tag} ${issue.message}`);
    }
  }

  console.log(`\n結果: ${reports.length} 件中 エラー ${errorCount} 件, 警告 ${warnCount} 件`);

  if (errorCount > 0) {
    console.error('品質チェックでエラーが検出されました。');
    process.exit(1);
  }
}

// 直接実行された場合のみ CLI として起動
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  run();
}
