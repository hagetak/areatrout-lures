// doc/brands.md・doc/lures.md（収録データの一覧）を生成する。
// バッチ（batch_enrich_lures.ts）が更新のたびに呼ぶ。手で再生成する場合: pnpm exec tsx scripts/catalog_docs.ts
import fs from 'node:fs';
import path from 'node:path';
import type { Brand, Lure } from '../lib/types';

const DOC_BRANDS = path.resolve('doc/brands.md');
const DOC_LURES = path.resolve('doc/lures.md');

export function regenerateDocs(brands: Brand[], lures: Lure[]): void {
  const today = new Date().toISOString().split('T')[0];
  const brandNameMap = new Map(brands.map((b) => [b.id, b.name]));

  const uniqueBrands = Array.from(new Map(brands.map((b) => [b.id, b])).values());
  const uniqueLures = Array.from(new Map(lures.map((l) => [l.id, l])).values());

  let brandsMd = `# エリアトラウトルアーメーカー一覧\n\n更新日: ${today}\n総メーカー数: ${uniqueBrands.length}\n\n`;
  for (const b of uniqueBrands) {
    brandsMd += `## ${b.name}${b.nameJa ? ` (${b.nameJa})` : ''}\n\n`;
    const updatedTag = b.lastUpdatedAt ? ` / **最終更新:** ${b.lastUpdatedAt.split('T')[0]}` : '';
    brandsMd += `- **ID:** \`${b.id}\` / **国:** ${b.country} / **価格帯:** ${b.priceRange}${updatedTag}\n`;
    brandsMd += `- **Homepage:** [${b.website}](${b.website})\n`;
    brandsMd += `- **メーカーの特徴:** ${b.description}\n`;
    if (b.logoSourceUrl) {
      brandsMd += `- **ロゴ出典:** [${b.logoSourceUrl}](${b.logoSourceUrl})\n`;
    }
    if (b.referenceSources?.length) {
      brandsMd += `- **参考・出典:** ${b.referenceSources.map((r) => `[${r.title}](${r.url})`).join(' / ')}\n`;
    }
    brandsMd += `\n`;
  }
  fs.writeFileSync(DOC_BRANDS, brandsMd, 'utf-8');

  let luresMd = `# エリアトラウトルアー一覧\n\n更新日: ${today}\n総ルアー数: ${uniqueLures.length}\n\n`;
  for (const l of uniqueLures) {
    const brandDisplay = brandNameMap.get(l.brandId) || l.brandId;
    luresMd += `## ${brandDisplay} - ${l.name}${l.nameJa ? `（${l.nameJa}）` : ''}\n\n`;
    const updatedTag = l.lastUpdatedAt ? ` | **最終更新:** ${l.lastUpdatedAt.split('T')[0]}` : '';
    luresMd += `- **Slug:** \`${l.slug}\` | **カテゴリ:** ${l.category} | **浮力:** ${l.buoyancy} | **素材:** ${l.bodyMaterial} | **対象魚:** ${l.targetFish.join(', ')}${updatedTag}\n`;
    if (l.officialProductUrl) {
      luresMd += `- **公式製品ページ:** [${l.officialProductUrl}](${l.officialProductUrl})\n`;
    }
    if (l.imageSourceUrl) {
      luresMd += `- **画像出典:** [${l.imageSourceUrl}](${l.imageSourceUrl})\n`;
    }
    if (l.referenceSources?.length) {
      luresMd += `- **参考記事・出典:** ${l.referenceSources.map((r) => `[${r.title}](${r.url})`).join(' / ')}\n`;
    }
    luresMd += `\n| バリエーション | 浮力 | 全長 (mm) | 自重 (g) | 潜行レンジ | フック |\n|---|---|---|---|---|---|\n`;
    for (const v of l.variations) {
      luresMd += `| ${v.name} | ${v.buoyancy || l.buoyancy} | ${v.lengthMm !== undefined ? `${v.lengthMm} mm` : '-'} | ${v.weightG} g | ${v.depthRange ?? '-'} | ${v.hookSize ?? '-'} |\n`;
    }
    luresMd += `\n`;
  }
  fs.writeFileSync(DOC_LURES, luresMd, 'utf-8');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('scripts/catalog_docs.ts')) {
  const brands = (JSON.parse(fs.readFileSync('data/brands.json', 'utf-8')) as { brands: Brand[] }).brands;
  const lures = (JSON.parse(fs.readFileSync('data/lures.json', 'utf-8')) as { lures: Lure[] }).lures;
  regenerateDocs(brands, lures);
  console.log(`doc/brands.md (${brands.length}) / doc/lures.md (${lures.length}) を再生成しました`);
}
