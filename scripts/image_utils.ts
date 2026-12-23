// 画像の縮小・再圧縮。バッチの保存時と、既存画像の一括処理（optimize_images.ts）で使う。
// 公式サイトの og:image は数 MB・拡張子と中身の形式が違うことがあるため、
// 保存前に「長辺の上限まで縮小」「拡張子どおりの形式に変換」「メタデータ除去」を行う。
import sharp from 'sharp';

export type ImageKind = 'lure' | 'brand';

// 長辺の上限。ルアー画像は OGP（1200x630）にも使うため 1200px。
// メーカー画像はカードの小さな表示だけなので 800px。
const MAX_EDGE: Record<ImageKind, number> = { lure: 1200, brand: 800 };

/**
 * 画像を縮小・再圧縮する。出力形式は保存先の拡張子に合わせる（.png → PNG、それ以外 → JPEG）。
 * 拡大はしない。EXIF などのメタデータは付けない（向きだけ反映する）。
 */
export async function optimizeImage(input: Buffer, kind: ImageKind, savePath: string): Promise<Buffer> {
  const maxEdge = MAX_EDGE[kind];
  const pipeline = sharp(input, { animated: false, limitInputPixels: 50_000_000 })
    .rotate()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true });

  if (/\.png$/i.test(savePath)) {
    // ロゴは透過を保つ。減色（パレット化）で写真でも大幅に小さくなる
    return pipeline.png({ palette: true, quality: 85, compressionLevel: 9, effort: 8 }).toBuffer();
  }
  // JPEG は透過を持てないため白で埋める（透過 PNG の背景が黒くなるのを防ぐ）
  return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
}
