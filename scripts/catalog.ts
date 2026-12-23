/**
 * ルアー・メーカーのカタログを引くコマンド（AI エージェント向け。人が使ってもよい）。
 * data/lures.json・data/brands.json を丸ごと読む代わりに使う。説明は lib/catalog.ts。
 *
 *   pnpm run catalog list            全ルアーを 1 件 1 行で
 *   pnpm run catalog brands          全メーカーを 1 件 1 行で
 *   pnpm run catalog show <slug>     ルアー 1 件の全項目（JSON）と本文のパス。名前の一部でもよい
 *   pnpm run catalog brand <slug>    メーカー 1 件の全項目と、そのメーカーのルアー一覧
 *   pnpm run catalog search <語...>  すべての語を含むルアー・メーカーの行（例: search シンキング ヤマメ）
 */
import { getAllBrands, getAllLures } from '../lib/data';
import {
  findBrands,
  findLures,
  formatBrandDetail,
  formatBrandList,
  formatLureDetail,
  formatLureList,
  lureLine,
  searchCatalog,
} from '../lib/catalog';

const MAX_DETAILS = 3;

function usage(): never {
  console.error(
    [
      '使い方:',
      '  pnpm run catalog list',
      '  pnpm run catalog brands',
      '  pnpm run catalog show <ルアーの slug または名前の一部>',
      '  pnpm run catalog brand <メーカーの slug または名前の一部>',
      '  pnpm run catalog search <語> [<語> ...]',
    ].join('\n')
  );
  process.exit(2);
}

function main(): void {
  const [command, ...args] = process.argv.slice(2);
  const lures = getAllLures();
  const brands = getAllBrands();
  const byId = new Map(brands.map((b) => [b.id, b]));
  const query = args.join(' ');

  switch (command) {
    case 'list':
      console.log(formatLureList(lures, brands));
      return;
    case 'brands':
      console.log(formatBrandList(brands, lures));
      return;
    case 'show': {
      if (!query) usage();
      const hits = findLures(query, lures, brands);
      if (!hits.length) {
        console.log(`「${query}」に当たるルアーはありません。search で探してください。`);
        process.exitCode = 1;
        return;
      }
      if (hits.length > MAX_DETAILS) {
        console.log(`# 「${query}」に当たるルアーが ${hits.length} 件あります。slug を指定してください:`);
        for (const l of hits) console.log(lureLine(l, byId.get(l.brandId)));
        return;
      }
      console.log(hits.map((l) => formatLureDetail(l, byId.get(l.brandId))).join('\n\n'));
      return;
    }
    case 'brand': {
      if (!query) usage();
      const hits = findBrands(query, brands);
      if (!hits.length) {
        console.log(`「${query}」に当たるメーカーはありません。brands で一覧を確認してください。`);
        process.exitCode = 1;
        return;
      }
      if (hits.length > MAX_DETAILS) {
        console.log(`# 「${query}」に当たるメーカーが ${hits.length} 件あります。slug を指定してください:`);
        for (const b of hits) console.log(`${b.slug} | ${b.name}`);
        return;
      }
      console.log(hits.map((b) => formatBrandDetail(b, lures)).join('\n\n'));
      return;
    }
    case 'search': {
      if (!args.length) usage();
      const lines = searchCatalog(args, lures, brands);
      console.log(`# 「${args.join(' ')}」をすべて含む行: ${lines.length} 件`);
      for (const line of lines) console.log(line);
      return;
    }
    default:
      usage();
  }
}

main();
