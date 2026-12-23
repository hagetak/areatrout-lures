// public/images/{lures,brands} の既存画像を一括で縮小・再圧縮する。
//   pnpm images:optimize
// 何度実行してもよい（小さくならない画像は書き換えない。ただし形式が拡張子と違う場合は変換する）。
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { optimizeImage, type ImageKind } from './image_utils';

const TARGETS: { dir: string; kind: ImageKind }[] = [
  { dir: 'public/images/lures', kind: 'lure' },
  { dir: 'public/images/brands', kind: 'brand' },
];

async function main() {
  let before = 0;
  let after = 0;
  let changed = 0;

  for (const { dir, kind } of TARGETS) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      if (!/\.(jpe?g|png)$/i.test(name)) continue;
      const file = path.join(dir, name);
      const input = fs.readFileSync(file);
      before += input.length;

      let output: Buffer;
      try {
        output = await optimizeImage(input, kind, file);
      } catch (err) {
        console.warn(`⚠️ skip ${file}: ${err instanceof Error ? err.message : String(err)}`);
        after += input.length;
        continue;
      }

      const expected = /\.png$/i.test(name) ? 'png' : 'jpeg';
      const actual = (await sharp(input).metadata()).format;
      const formatMismatch = actual !== expected;

      if (output.length < input.length || formatMismatch) {
        fs.writeFileSync(file, output);
        after += output.length;
        changed++;
        console.log(
          `${file}: ${(input.length / 1024).toFixed(0)}KB → ${(output.length / 1024).toFixed(0)}KB${formatMismatch ? ` (${actual} → ${expected})` : ''}`
        );
      } else {
        after += input.length;
      }
    }
  }

  console.log(
    `\n${changed} 件を更新: 合計 ${(before / 1024 / 1024).toFixed(2)}MB → ${(after / 1024 / 1024).toFixed(2)}MB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
