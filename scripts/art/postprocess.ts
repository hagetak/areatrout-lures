/**
 * 生成したマスター画像からの派生出力（favicon / アプリアイコン / OGP 背景 / プレースホルダー / SNS 各サイズ / SNS の文字入り版）。
 *
 * - .ico は外部パッケージ不要で PNG フレームを標準 ICO コンテナに格納（16/32/48px）
 * - SNS のヘッダー・バナー・エンドカードの日本語の文字は、AI に描かせず Playwright で描く（文字崩れを防ぐ）
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { chromePath } from '../short-video/media';

export interface IcoFrame {
  size: number;
  data: Buffer;
}

/**
 * PNG バッファ群（16/32/48px など）を標準 ICO バイナリ（PNG-in-ICO）にパックする。
 * すべてのモダンブラウザ・OS でサポートされる高画質アルファ付き形式。
 */
export function buildIco(frames: IcoFrame[]): Buffer {
  if (frames.length === 0) throw new Error('ICO には最低 1 枚のフレームが必要です');
  const headerSize = 6;
  const entrySize = 16;
  const dirSize = headerSize + entrySize * frames.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(frames.length, 4);

  const entries: Buffer[] = [];
  let offset = dirSize;
  for (const frame of frames) {
    if (frame.size <= 0 || frame.size > 256) {
      throw new Error(`ICO フレームサイズが範囲外です: ${frame.size}`);
    }
    const entry = Buffer.alloc(entrySize);
    const dim = frame.size === 256 ? 0 : frame.size;
    entry.writeUInt8(dim, 0); // width
    entry.writeUInt8(dim, 1); // height
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(frame.data.length, 8); // bytes in resource
    entry.writeUInt32LE(offset, 12); // image offset
    entries.push(entry);
    offset += frame.data.length;
  }

  return Buffer.concat([header, ...entries, ...frames.map((f) => f.data)]);
}

function ensureDir(filePath: string) {
  mkdirSync(dirname(filePath), { recursive: true });
}

/**
 * 角丸マスクを適用した PNG を生成する（YouTube 動画透かし・アプリアイコン向け）。
 */
async function roundedPng(src: Buffer, size: number, radiusPx: number): Promise<Buffer> {
  const resized = await sharp(src)
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .ensureAlpha()
    .png()
    .toBuffer();
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${size}" height="${size}" rx="${radiusPx}" ry="${radiusPx}" fill="#fff"/></svg>`
  );
  return sharp(resized)
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

/**
 * マスターブランドアイコンから favicon・アプリアイコン・各 SNS プロフィール画像を派生生成する。
 */
export async function deriveBrandIcons(masterPng: Buffer, root: string): Promise<string[]> {
  const written: string[] = [];
  const write = (rel: string, buf: Buffer) => {
    const abs = join(root, rel);
    ensureDir(abs);
    writeFileSync(abs, buf);
    written.push(rel);
  };

  // 1. Multi-size favicon.ico（角丸マスク付きでブラウザタブでも綺麗に見える）
  const icoSizes = [16, 32, 48];
  const icoFrames: IcoFrame[] = await Promise.all(
    icoSizes.map(async (size) => ({
      size,
      data: await roundedPng(masterPng, size, Math.max(2, Math.round(size * 0.18))),
    }))
  );
  write('public/favicon.ico', buildIco(icoFrames));

  // 2. Next.js App Router アイコン & PWA アイコン
  write('app/icon.png', await roundedPng(masterPng, 512, 96));
  write('app/apple-icon.png', await sharp(masterPng).resize(180, 180, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer());
  write('public/icon-192.png', await sharp(masterPng).resize(192, 192, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer());
  write('public/icon-512.png', await sharp(masterPng).resize(512, 512, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer());

  // 3. サイト内ヘッダー / OGP 埋め込み用 PNG（OGP の satori は WebP 非対応のため PNG も置く）
  write('public/art/icon/brand-mark-128.png', await roundedPng(masterPng, 128, 24));

  // 4. 各 SNS のプロフィール画像（正方形のまま。各 SNS が丸く切り抜く）
  const square = (size: number) => sharp(masterPng).resize(size, size, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer();
  write('assets/sns/x/x-avatar.png', await square(400));
  write('assets/sns/youtube/yt-avatar.png', await square(800));
  write('assets/sns/youtube/yt-watermark.png', await roundedPng(masterPng, 150, 30));
  write('assets/sns/instagram/ig-avatar.png', await square(1080));
  write('assets/sns/tiktok/tiktok-avatar.png', await square(1080));

  return written;
}

/**
 * サイト素材から OGP 背景・プレースホルダーなどの派生画像を生成する。
 */
export async function deriveSharedAssets(root: string): Promise<string[]> {
  const written: string[] = [];

  // placeholder-lure.webp → public/images/placeholder.png（既存参照との互換性）
  const placeholderSrc = join(root, 'public/art/site/placeholder-lure.webp');
  if (existsSync(placeholderSrc)) {
    const out = join(root, 'public/images/placeholder.png');
    ensureDir(out);
    await sharp(placeholderSrc).resize(800, 600, { fit: 'cover' }).png({ compressionLevel: 9 }).toFile(out);
    written.push('public/images/placeholder.png');
  }

  // OGP 用背景 PNG（app/opengraph-image.tsx の ImageResponse で読み込めるよう 1200x630 PNG を用意）
  const heroSrc = join(root, 'public/art/site/hero-area.webp');
  if (existsSync(heroSrc)) {
    const out = join(root, 'public/art/site/ogp-bg.png');
    ensureDir(out);
    await sharp(heroSrc)
      .resize(1200, 630, { fit: 'cover', position: 'centre' })
      .png({ compressionLevel: 9 })
      .toFile(out);
    written.push('public/art/site/ogp-bg.png');
  }

  // yt-thumb-bg-16x9.png → X の投稿用 16:9 プレート（1200x675）
  const thumbSrc = join(root, 'assets/sns/youtube/yt-thumb-bg-16x9.png');
  if (existsSync(thumbSrc)) {
    const out = join(root, 'assets/sns/x/x-post-template.png');
    ensureDir(out);
    await sharp(thumbSrc).resize(1200, 675, { fit: 'cover' }).png().toFile(out);
    written.push('assets/sns/x/x-post-template.png');
  }

  // yt-shorts-cover-bg.png → Instagram ストーリーズと TikTok のカバー（9:16）
  const shortSrc = join(root, 'assets/sns/youtube/yt-shorts-cover-bg.png');
  if (existsSync(shortSrc)) {
    for (const rel of ['assets/sns/instagram/ig-story-bg-9x16.png', 'assets/sns/tiktok/tiktok-cover-bg-9x16.png']) {
      const out = join(root, rel);
      ensureDir(out);
      await sharp(shortSrc).resize(1080, 1920, { fit: 'cover' }).png().toFile(out);
      written.push(rel);
    }
  }

  return written;
}

/** SNS の文字入り画像に入れる文言（サイト名・ドメインを変えるときはここだけ直す） */
export const SNS_TEXT = {
  siteName: 'エリアトラウトルアー図鑑',
  eyebrow: '管理釣り場のトラウトルアー 比較データベース',
  headerSub: 'スプーン・クランク・ミノー・バイブを、重さ・泳層・カラーで横断比較',
  bannerSub: 'エリアトラウトのルアーを、重さ・泳層・カラーで比べる',
  endcardSub: '重さ・泳層・カラーで<br/>次に投げる1本を横断比較',
  meta: 'スプーン・クランク・ミノー',
  domain: 'areatrout.jp',
} as const;

function fileDataUri(absPath: string, mime: string): string {
  return `data:${mime};base64,${readFileSync(absPath).toString('base64')}`;
}

const FONT_STACK =
  "'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', 'Noto Sans CJK JP', 'Yu Gothic', sans-serif";

// サイトの配色（ポンドブルー × オレ金オレンジ）
const C = {
  text: '#F5F9FF',
  sub: '#DBEAFE',
  accent: '#FDBA74',
  url: '#FFD166',
  scrim: '10, 30, 60',
  pillBg: 'rgba(29, 78, 137, 0.72)',
  pillBorder: 'rgba(191, 219, 254, 0.42)',
  border: 'rgba(191, 219, 254, 0.38)',
};

interface ComposeTarget {
  rel: string;
  w: number;
  h: number;
  html: string;
}

/** 文字入り SNS 画像の HTML を組み立てる（背景のクリーン版があるものだけ）。描画はしない */
export function buildBrandedSnsTargets(root: string): ComposeTarget[] {
  const iconPng = join(root, 'public/art/icon/brand-mark-128.png');
  const xClean = join(root, 'assets/sns/x/x-header-clean.png');
  const ytClean = join(root, 'assets/sns/youtube/yt-banner-clean.png');
  const shortClean = join(root, 'assets/sns/youtube/yt-shorts-cover-bg.png');
  if (!existsSync(iconPng)) return [];
  const iconUri = fileDataUri(iconPng, 'image/png');
  const T = SNS_TEXT;
  const targets: ComposeTarget[] = [];
  const base = (w: number, h: number, bg: string) =>
    `* { box-sizing: border-box; margin: 0; padding: 0; }
     body { width: ${w}px; height: ${h}px; overflow: hidden; position: relative; font-family: ${FONT_STACK}; color: ${C.text};
            background: url('${bg}') center / cover no-repeat; }`;

  if (existsSync(xClean)) {
    // X ヘッダー（1500x500）。左下のアイコンと重ならないよう、左に余白を取る
    targets.push({
      rel: 'assets/sns/x/x-header.png',
      w: 1500,
      h: 500,
      html: `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
        ${base(1500, 500, fileDataUri(xClean, 'image/png'))}
        .scrim { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(${C.scrim}, 0.86) 0%, rgba(${C.scrim}, 0.70) 48%, rgba(${C.scrim}, 0.15) 86%, rgba(${C.scrim}, 0.1) 100%); }
        .content { position: relative; z-index: 1; height: 100%; display: flex; flex-direction: column; justify-content: center; padding: 40px 80px 56px 240px; gap: 16px; }
        .row { display: flex; align-items: center; gap: 18px; }
        .logo { width: 64px; height: 64px; border-radius: 14px; box-shadow: 0 8px 24px rgba(0,0,0,0.35); border: 1px solid ${C.border}; }
        .pill { display: inline-flex; padding: 6px 18px; border-radius: 999px; background: ${C.pillBg}; border: 1px solid ${C.pillBorder}; color: ${C.sub}; font-size: 18px; font-weight: 700; letter-spacing: 0.06em; }
        h1 { font-size: 56px; font-weight: 800; letter-spacing: 0.02em; line-height: 1.15; text-shadow: 0 4px 18px rgba(0,0,0,0.42); }
        .sub { font-size: 24px; font-weight: 600; color: ${C.sub}; text-shadow: 0 2px 10px rgba(0,0,0,0.45); }
        .meta { display: flex; gap: 16px; font-size: 18px; color: ${C.accent}; font-weight: 700; letter-spacing: 0.05em; }
      </style></head><body>
        <div class="scrim"></div>
        <div class="content">
          <div class="row"><img class="logo" src="${iconUri}" alt="" /><span class="pill">${T.eyebrow}</span></div>
          <h1>${T.siteName}</h1>
          <p class="sub">${T.headerSub}</p>
          <div class="meta"><span>${T.meta}</span><span>|</span><span>${T.domain}</span></div>
        </div>
      </body></html>`,
    });
  }

  if (existsSync(ytClean)) {
    // YouTube バナー（2560x1440）。どの端末でも見える中央 1546x423 に文字を置く
    targets.push({
      rel: 'assets/sns/youtube/yt-banner.png',
      w: 2560,
      h: 1440,
      html: `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
        ${base(2560, 1440, fileDataUri(ytClean, 'image/png'))}
        .scrim { position: absolute; inset: 0; background: radial-gradient(ellipse 68% 36% at 50% 50%, rgba(${C.scrim}, 0.78) 0%, rgba(${C.scrim}, 0.45) 65%, rgba(${C.scrim}, 0.22) 100%); }
        .safe { position: absolute; left: 507px; top: 508px; width: 1546px; height: 423px; display: flex; align-items: center; justify-content: center; gap: 40px; padding: 0 48px; }
        .logo { width: 152px; height: 152px; border-radius: 32px; flex-shrink: 0; box-shadow: 0 14px 36px rgba(0,0,0,0.45); border: 2px solid ${C.border}; }
        .text { display: flex; flex-direction: column; gap: 14px; }
        .eyebrow { align-self: flex-start; padding: 7px 22px; border-radius: 999px; background: ${C.pillBg}; border: 1px solid ${C.pillBorder}; color: ${C.sub}; font-size: 24px; font-weight: 700; letter-spacing: 0.06em; }
        h1 { font-size: 86px; font-weight: 800; line-height: 1.1; letter-spacing: 0.03em; text-shadow: 0 6px 24px rgba(0,0,0,0.5); }
        .sub { font-size: 32px; font-weight: 600; color: ${C.sub}; text-shadow: 0 3px 14px rgba(0,0,0,0.48); }
        .url { font-size: 26px; font-weight: 700; color: ${C.url}; letter-spacing: 0.06em; }
      </style></head><body>
        <div class="scrim"></div>
        <div class="safe">
          <img class="logo" src="${iconUri}" alt="" />
          <div class="text">
            <span class="eyebrow">${T.eyebrow}</span>
            <h1>${T.siteName}</h1>
            <p class="sub">${T.bannerSub}</p>
            <p class="url">${T.domain}</p>
          </div>
        </div>
      </body></html>`,
    });
  }

  if (existsSync(shortClean)) {
    // 縦動画のエンドカード（1080x1920）。上の260pxと下の35%は各アプリの UI が重なるので避ける
    targets.push({
      rel: 'assets/sns/tiktok/tiktok-endcard-9x16.png',
      w: 1080,
      h: 1920,
      html: `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
        ${base(1080, 1920, fileDataUri(shortClean, 'image/png'))}
        .scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(${C.scrim}, 0.72) 0%, rgba(${C.scrim}, 0.6) 48%, rgba(${C.scrim}, 0.8) 100%); }
        .card { position: absolute; top: 430px; left: 96px; right: 96px; padding: 64px 48px; border-radius: 36px; background: rgba(${C.scrim}, 0.82);
                border: 1.5px solid ${C.border}; box-shadow: 0 24px 60px rgba(0,0,0,0.45); display: flex; flex-direction: column; align-items: center; text-align: center; gap: 24px; }
        .logo { width: 128px; height: 128px; border-radius: 28px; border: 2px solid ${C.border}; box-shadow: 0 10px 28px rgba(0,0,0,0.38); }
        h1 { font-size: 58px; font-weight: 800; letter-spacing: 0.02em; line-height: 1.2; }
        .sub { font-size: 30px; font-weight: 600; color: ${C.sub}; line-height: 1.55; }
        .search { margin-top: 8px; padding: 18px 36px; border-radius: 999px; background: ${C.text}; color: #14365F; font-size: 30px; font-weight: 800; box-shadow: 0 10px 28px rgba(0,0,0,0.28); }
        .url { font-size: 26px; font-weight: 700; color: ${C.url}; letter-spacing: 0.06em; }
      </style></head><body>
        <div class="scrim"></div>
        <div class="card">
          <img class="logo" src="${iconUri}" alt="" />
          <h1>${T.siteName}</h1>
          <p class="sub">${T.endcardSub}</p>
          <div class="search">${T.siteName} で検索</div>
          <p class="url">${T.domain}</p>
        </div>
      </body></html>`,
    });
  }
  return targets;
}

/** 文字入りの SNS 画像（X ヘッダー・YouTube バナー・縦動画のエンドカード）を Chrome で描いて保存する */
export async function composeBrandedSns(root: string): Promise<string[]> {
  const targets = buildBrandedSnsTargets(root);
  if (targets.length === 0) return [];
  const browser = await chromium.launch({ executablePath: chromePath() });
  const written: string[] = [];
  try {
    for (const t of targets) {
      const page = await browser.newPage({ viewport: { width: t.w, height: t.h }, deviceScaleFactor: 1 });
      await page.setContent(t.html, { waitUntil: 'load' });
      const abs = join(root, t.rel);
      ensureDir(abs);
      await page.screenshot({ path: abs, type: 'png' });
      await page.close();
      written.push(t.rel);
    }
  } finally {
    await browser.close();
  }
  return written;
}
