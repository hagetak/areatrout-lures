/**
 * 生成したマスター画像からの派生出力（favicon / アプリアイコン / OGP 背景 / プレースホルダー）。
 *
 * - .ico は外部パッケージ不要で PNG フレームを標準 ICO コンテナに格納（16/32/48px）
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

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

  return written;
}
