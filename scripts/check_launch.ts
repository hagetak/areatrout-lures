import fs from 'fs';
import path from 'path';
import { getAllBrands, getAllLures } from '../lib/data';
import { normalizeSiteUrl } from '../lib/utils';
import type { Brand, Lure } from '../lib/types';

export interface LaunchCheckReport {
  env: {
    siteUrl: {
      raw: string | undefined;
      effective: string;
      isDefault: boolean;
    };
    amazonTag: {
      value: string | undefined;
      isSet: boolean;
    };
    rakutenAffiliateId: {
      value: string | undefined;
      isSet: boolean;
    };
    rakutenApi: {
      appIdSet: boolean;
      accessKeySet: boolean;
    };
    adsenseClientId: {
      value: string | undefined;
      isSet: boolean;
    };
  };
  content: {
    totalLures: number;
    totalBrands: number;
    totalVariations: number;
    lureContentCount: number;
    brandContentCount: number;
    totalContentCount: number;
  };
  purchaseLinks: {
    variationsWithAmazon: number;
    variationsWithRakuten: number;
    variationsWithAnyPurchaseLink: number;
    luresWithAmazon: number;
    luresWithRakuten: number;
    luresWithAnyPurchaseLink: number;
    variationsWithOfficial: number;
    luresWithOfficial: number;
  };
  images: {
    luresWithImage: number;
    luresWithValidImageFile: number;
    brandsWithLogo: number;
    brandsWithValidLogoFile: number;
    lureFilesCount: number;
    brandFilesCount: number;
  };
  pendingItems: string[];
}

const DEFAULT_SITE_URL = 'https://areatrout.jp';

function countFilesInDir(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  return fs
    .readdirSync(dirPath)
    .filter((f) => !f.startsWith('.') && fs.statSync(path.join(dirPath, f)).isFile()).length;
}

/**
 * サイト公開前の各項目の設定状況とコンテンツ件数をチェックする。
 */
export function checkLaunchStatus(): LaunchCheckReport {
  const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const effectiveSiteUrl = normalizeSiteUrl(rawSiteUrl);
  // 未設定、または正規化値が既定値 (https://areatrout.jp) の場合は未設定（未決定）とみなす
  const isDefaultSiteUrl = !rawSiteUrl || effectiveSiteUrl === DEFAULT_SITE_URL;

  const amazonTag = process.env.NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG || process.env.AMAZON_ASSOCIATE_TAG || '';
  const rakutenAffiliateId =
    process.env.NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID || process.env.RAKUTEN_AFFILIATE_ID || '';
  const rakutenAppId = process.env.RAKUTEN_APP_ID || '';
  const rakutenAccessKey = process.env.RAKUTEN_ACCESS_KEY || '';
  const adsenseClientId = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '';

  const lures: Lure[] = getAllLures();
  const brands: Brand[] = getAllBrands();

  let totalVariations = 0;
  let variationsWithAmazon = 0;
  let variationsWithRakuten = 0;
  let variationsWithAnyPurchaseLink = 0;
  let variationsWithOfficial = 0;

  let luresWithAmazon = 0;
  let luresWithRakuten = 0;
  let luresWithAnyPurchaseLink = 0;
  let luresWithOfficial = 0;

  let luresWithImage = 0;
  let luresWithValidImageFile = 0;

  const contentLuresDir = path.join(process.cwd(), 'data', 'content', 'lures');
  const contentBrandsDir = path.join(process.cwd(), 'data', 'content', 'brands');
  const publicDir = path.join(process.cwd(), 'public');

  let lureContentCount = 0;
  for (const lure of lures) {
    const contentFile = path.join(contentLuresDir, `${lure.slug}.json`);
    if (fs.existsSync(contentFile)) {
      lureContentCount++;
    }

    if (lure.image) {
      luresWithImage++;
      const relativePath = lure.image.replace(/^\//, '');
      if (fs.existsSync(path.join(publicDir, relativePath))) {
        luresWithValidImageFile++;
      }
    }

    let hasAmazon = false;
    let hasRakuten = false;
    let hasOfficial = false;

    for (const v of lure.variations || []) {
      totalVariations++;
      const vHasAmazon = Boolean(v.amazonLink || v.asin);
      const vHasRakuten = Boolean(v.rakutenLink || v.rakutenItemCode);
      const vHasOfficial = Boolean(v.officialLink);

      if (vHasAmazon) variationsWithAmazon++;
      if (vHasRakuten) variationsWithRakuten++;
      if (vHasAmazon || vHasRakuten) variationsWithAnyPurchaseLink++;
      if (vHasOfficial) variationsWithOfficial++;

      if (vHasAmazon) hasAmazon = true;
      if (vHasRakuten) hasRakuten = true;
      if (vHasOfficial) hasOfficial = true;
    }

    if (hasAmazon) luresWithAmazon++;
    if (hasRakuten) luresWithRakuten++;
    if (hasAmazon || hasRakuten) luresWithAnyPurchaseLink++;
    if (hasOfficial) luresWithOfficial++;
  }

  let brandContentCount = 0;
  let brandsWithLogo = 0;
  let brandsWithValidLogoFile = 0;

  for (const brand of brands) {
    const contentFile = path.join(contentBrandsDir, `${brand.slug}.json`);
    if (fs.existsSync(contentFile)) {
      brandContentCount++;
    }

    if (brand.logo) {
      brandsWithLogo++;
      const relativePath = brand.logo.replace(/^\//, '');
      if (fs.existsSync(path.join(publicDir, relativePath))) {
        brandsWithValidLogoFile++;
      }
    }
  }

  const lureFilesCount = countFilesInDir(path.join(publicDir, 'images', 'lures'));
  const brandFilesCount = countFilesInDir(path.join(publicDir, 'images', 'brands'));

  const pendingItems: string[] = [];

  if (isDefaultSiteUrl) {
    pendingItems.push(
      '【ドメイン】NEXT_PUBLIC_SITE_URL が既定値（https://areatrout.jp）または未設定です。本番ドメイン決定後に GitHub Variable へ設定してください。'
    );
  }

  if (!amazonTag) {
    pendingItems.push(
      '【アフィリエイト】Amazon アソシエイトタグ（NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG）が未設定です。'
    );
  }

  if (!rakutenAffiliateId) {
    pendingItems.push(
      '【アフィリエイト】楽天アフィリエイトID（NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID）が未設定です。'
    );
  }

  if (lureContentCount === 0 && brandContentCount === 0) {
    pendingItems.push(
      '【本文生成】本文（data/content）が 0 件です。Actions の「Content: Batch Enrich Lures」を実行して本文を生成してください。'
    );
  } else if (lureContentCount < lures.length) {
    pendingItems.push(
      `【本文生成】ルアー本文が一部未生成です（${lureContentCount}/${lures.length} 件）。`
    );
  }

  if (variationsWithAnyPurchaseLink === 0) {
    pendingItems.push(
      '【購入リンク】購入リンクが 0 件です。アフィリエイト ID 設定後に「Maintenance: Sync Affiliates」を実行してください。'
    );
  }

  if (luresWithImage === 0 && brandsWithLogo === 0) {
    pendingItems.push(
      '【画像】ルアー画像およびメーカーロゴが 0 件です。バッチまたは手動で画像を配置してください（未登録時は SVG 代替表示）。'
    );
  }

  return {
    env: {
      siteUrl: {
        raw: rawSiteUrl,
        effective: effectiveSiteUrl,
        isDefault: isDefaultSiteUrl,
      },
      amazonTag: {
        value: amazonTag || undefined,
        isSet: Boolean(amazonTag),
      },
      rakutenAffiliateId: {
        value: rakutenAffiliateId || undefined,
        isSet: Boolean(rakutenAffiliateId),
      },
      rakutenApi: {
        appIdSet: Boolean(rakutenAppId),
        accessKeySet: Boolean(rakutenAccessKey),
      },
      adsenseClientId: {
        value: adsenseClientId || undefined,
        isSet: Boolean(adsenseClientId),
      },
    },
    content: {
      totalLures: lures.length,
      totalBrands: brands.length,
      totalVariations,
      lureContentCount,
      brandContentCount,
      totalContentCount: lureContentCount + brandContentCount,
    },
    purchaseLinks: {
      variationsWithAmazon,
      variationsWithRakuten,
      variationsWithAnyPurchaseLink,
      luresWithAmazon,
      luresWithRakuten,
      luresWithAnyPurchaseLink,
      variationsWithOfficial,
      luresWithOfficial,
    },
    images: {
      luresWithImage,
      luresWithValidImageFile,
      brandsWithLogo,
      brandsWithValidLogoFile,
      lureFilesCount,
      brandFilesCount,
    },
    pendingItems,
  };
}

function pct(count: number, total: number): string {
  if (total === 0) return '0.0%';
  return `${((count / total) * 100).toFixed(1)}%`;
}

/**
 * レポートを人間が読みやすい形式でコンソールに出力する。
 */
export function printLaunchCheckReport(report: LaunchCheckReport): void {
  const line = '='.repeat(64);
  const subline = '-'.repeat(64);

  console.log(`\n${line}`);
  console.log('  エリアトラウトルアー図鑑 - 公開前チェック (pnpm check:launch)');
  console.log(`${line}\n`);

  // --- 1. 環境変数 ---
  console.log('【1. 環境変数】');
  if (report.env.siteUrl.isDefault) {
    console.log(
      `  [未設定] NEXT_PUBLIC_SITE_URL: 既定値 (${report.env.siteUrl.effective}) のままです`
    );
  } else {
    console.log(`  [OK]     NEXT_PUBLIC_SITE_URL: ${report.env.siteUrl.effective}`);
  }

  if (report.env.amazonTag.isSet) {
    console.log(`  [OK]     Amazon アソシエイトタグ: 設定済み (${report.env.amazonTag.value})`);
  } else {
    console.log('  [未設定] Amazon アソシエイトタグ (NEXT_PUBLIC_AMAZON_ASSOCIATE_TAG): 未設定');
  }

  if (report.env.rakutenAffiliateId.isSet) {
    console.log(`  [OK]     楽天アフィリエイトID: 設定済み (${report.env.rakutenAffiliateId.value})`);
  } else {
    console.log('  [未設定] 楽天アフィリエイトID (NEXT_PUBLIC_RAKUTEN_AFFILIATE_ID): 未設定');
  }

  if (report.env.rakutenApi.appIdSet && report.env.rakutenApi.accessKeySet) {
    console.log('  [OK]     楽天 API 認証情報 (RAKUTEN_APP_ID / ACCESS_KEY): 設定済み');
  } else {
    console.log('  [補足]   楽天 API 認証情報 (RAKUTEN_APP_ID / ACCESS_KEY): 未設定（同期に必要）');
  }

  if (report.env.adsenseClientId.isSet) {
    console.log(`  [OK]     AdSense クライアントID: 設定済み (${report.env.adsenseClientId.value})`);
  } else {
    console.log('  [情報]   AdSense クライアントID (NEXT_PUBLIC_ADSENSE_CLIENT_ID): 未設定（本文生成後に申請）');
  }

  console.log(`\n${subline}\n`);

  // --- 2. 本文 (data/content) ---
  console.log('【2. 本文 (data/content)】');
  const lurePct = pct(report.content.lureContentCount, report.content.totalLures);
  const brandPct = pct(report.content.brandContentCount, report.content.totalBrands);
  const lureStatus = report.content.lureContentCount > 0 ? '[OK]' : '[未作成]';
  const brandStatus = report.content.brandContentCount > 0 ? '[OK]' : '[未作成]';

  console.log(
    `  ${lureStatus.padEnd(8)} ルアー本文:   ${report.content.lureContentCount} / ${report.content.totalLures} 件 (${lurePct})`
  );
  console.log(
    `  ${brandStatus.padEnd(8)} メーカー本文: ${report.content.brandContentCount} / ${report.content.totalBrands} 件 (${brandPct})`
  );

  console.log(`\n${subline}\n`);

  // --- 3. 購入リンク ---
  console.log('【3. 購入リンク (Amazon / 楽天)】');
  const purchaseLurePct = pct(
    report.purchaseLinks.luresWithAnyPurchaseLink,
    report.content.totalLures
  );
  const purchaseVarPct = pct(
    report.purchaseLinks.variationsWithAnyPurchaseLink,
    report.content.totalVariations
  );
  const purchaseStatus =
    report.purchaseLinks.variationsWithAnyPurchaseLink > 0 ? '[OK]' : '[未設定]';

  console.log(
    `  ${purchaseStatus.padEnd(8)} 購入リンクありルアー: ${report.purchaseLinks.luresWithAnyPurchaseLink} / ${report.content.totalLures} 件 (${purchaseLurePct})`
  );
  console.log(
    `           全バリエーション:     ${report.purchaseLinks.variationsWithAnyPurchaseLink} / ${report.content.totalVariations} 件 (${purchaseVarPct})`
  );
  console.log(
    `           - Amazonリンク:       ${report.purchaseLinks.variationsWithAmazon} 件 (${report.purchaseLinks.luresWithAmazon} ルアー)`
  );
  console.log(
    `           - 楽天リンク:         ${report.purchaseLinks.variationsWithRakuten} 件 (${report.purchaseLinks.luresWithRakuten} ルアー)`
  );
  console.log(
    `           - 公式製品リンク:     ${report.purchaseLinks.variationsWithOfficial} 件 (${report.purchaseLinks.luresWithOfficial} ルアー)`
  );

  console.log(`\n${subline}\n`);

  // --- 4. 画像 ---
  console.log('【4. 画像 (ルアー外観・メーカーロゴ)】');
  const imgPct = pct(report.images.luresWithImage, report.content.totalLures);
  const logoPct = pct(report.images.brandsWithLogo, report.content.totalBrands);
  const imgStatus = report.images.luresWithImage > 0 ? '[OK]' : '[未設定]';
  const logoStatus = report.images.brandsWithLogo > 0 ? '[OK]' : '[未設定]';

  console.log(
    `  ${imgStatus.padEnd(8)} ルアー画像登録:   ${report.images.luresWithImage} / ${report.content.totalLures} 件 (${imgPct}) [実ファイル: ${report.images.luresWithValidImageFile} 枚, ディレクトリ内: ${report.images.lureFilesCount} 枚]`
  );
  console.log(
    `  ${logoStatus.padEnd(8)} メーカーロゴ登録: ${report.images.brandsWithLogo} / ${report.content.totalBrands} 件 (${logoPct}) [実ファイル: ${report.images.brandsWithValidLogoFile} 枚, ディレクトリ内: ${report.images.brandFilesCount} 枚]`
  );

  console.log(`\n${line}`);

  // --- 5. 未設定・要対応項目サマリー ---
  if (report.pendingItems.length === 0) {
    console.log('  🎉 すべての必須項目が準備完了しています！公開可能です。');
  } else {
    console.log(`  ⚠️  公開前の未設定・要対応項目 (${report.pendingItems.length} 件):`);
    for (let i = 0; i < report.pendingItems.length; i++) {
      console.log(`   ${i + 1}. ${report.pendingItems[i]}`);
    }
    console.log('\n  ※ 各項目の詳しい対応手順は doc/launch-checklist.md を参照してください。');
  }
  console.log(`${line}\n`);
}

if (process.argv[1]?.endsWith('check_launch.ts')) {
  const report = checkLaunchStatus();
  printLaunchCheckReport(report);
}
