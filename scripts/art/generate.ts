/**
 * エリアトラウトルアー図鑑 アセット自動生成スクリプト（hagetak/Liangshan scripts/art/generate.ts 準拠）。
 * サイト内ビジュアル・favicon/アプリアイコン・ショート動画用の背景・SNS 素材（X / YouTube / Instagram / TikTok）を一括生成する。
 * 生成しない場合でも、サイトには SVG から作ったアイコン・バナーが入っている。
 *
 *   pnpm art --dry-run                        一覧・プロンプト・概算費用だけ（課金なし）
 *   pnpm art --selftest                       API を呼ばず合成画像で加工パイプラインだけ確認
 *   pnpm art --kind icon,site                 アイコンとサイト素材だけ生成
 *   pnpm art --only brand-mark,hero-area    指定キーだけ生成
 *   pnpm art --force                          既存ファイルを上書きして作り直す
 *   pnpm art --ref public/art/site/hero-area.webp  参照画像でトーンを揃える
 *   pnpm art --kind sns,highlight             SNS 素材と Instagram ハイライトカバーだけ生成
 *   pnpm art --derive-only                    API を呼ばず既存マスターから favicon・OGP 背景・SNS 派生と文字入り版だけ再生成
 *   pnpm art --derive-only --no-compose       文字入り版の合成（Chrome を使う）を省く
 *
 * 認証（どちらか）
 *   A) Vertex AI（既定・GCP クレジット）:
 *      GOOGLE_CLOUD_PROJECT=<ID>（未指定なら `gcloud config get-value project`）
 *      [GOOGLE_CLOUD_REGION=global]
 *      トークンは `gcloud auth print-access-token`（または GOOGLE_ACCESS_TOKEN）
 *   B) Gemini API:
 *      ART_PROVIDER=gemini GEMINI_API_KEY=<キー>
 *   モデル: ART_MODEL（既定: Vertex AI = gemini-3.1-flash-image / Gemini API = gemini-3.1-flash-image-preview）
 *
 * 生 PNG は .art/raw/（gitignore 済み）に保存し、処理済み画像を各出力先へ配置する。
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { catalog, type Asset, type Kind } from './catalog';
import { composeBrandedSns, deriveBrandIcons, deriveSharedAssets } from './postprocess';

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(`--${n}`);
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const ROOT = process.cwd();
const SELFTEST = flag('selftest');
const BASE_OUT = SELFTEST ? join(ROOT, '.art/selftest') : ROOT;
const RAW = join(ROOT, '.art/raw');
const MANIFEST = SELFTEST
  ? join(ROOT, '.art/selftest/artManifest.json')
  : join(ROOT, 'src/data/artManifest.json');

mkdirSync(RAW, { recursive: true });
mkdirSync(dirname(MANIFEST), { recursive: true });
if (!existsSync(MANIFEST)) {
  writeFileSync(MANIFEST, JSON.stringify({ icon: [], site: [], sns: [], highlight: [], common: [] }, null, 2) + '\n');
}

const provider = process.env.ART_PROVIDER ?? 'vertex';
const model =
  process.env.ART_MODEL ??
  (provider === 'gemini' ? 'gemini-3.1-flash-image-preview' : 'gemini-3.1-flash-image');
const REF = opt('ref');
const PRICE_PER_IMAGE = Number(process.env.ART_PRICE ?? 0.04);

const kinds = opt('kind')?.split(',') as Kind[] | undefined;
const only = opt('only')?.split(',');
const limit = opt('limit') ? Number(opt('limit')) : Infinity;
const outPath = (a: Asset) => join(BASE_OUT, a.out);

const counts: Record<string, number> = {};
const todo = catalog()
  .filter((a) => !kinds || kinds.includes(a.kind))
  .filter((a) => !only || only.includes(a.key))
  .filter((a) => {
    counts[a.kind] = (counts[a.kind] ?? 0) + 1;
    return counts[a.kind] <= limit;
  })
  .filter((a) => flag('force') || !existsSync(outPath(a)));

const byKind = todo.reduce<Record<string, number>>((m, a) => ((m[a.kind] = (m[a.kind] ?? 0) + 1), m), {});
console.log(
  `provider=${provider} model=${model}  生成予定 ${todo.length}枚 ${JSON.stringify(byKind)}（概算 $${(todo.length * PRICE_PER_IMAGE).toFixed(2)}）`
);

if (flag('dry-run')) {
  mkdirSync(join(ROOT, '.art'), { recursive: true });
  writeFileSync(join(ROOT, '.art/prompts.json'), JSON.stringify(todo, null, 2) + '\n');
  for (const a of todo) {
    console.log(`\n[${a.kind}:${a.key}] -> ${a.out} (${a.w}x${a.h}, ${a.aspect})\n  用途: ${a.usage}\n  ${a.prompt}`);
  }
  console.log('\n全プロンプト: .art/prompts.json');
  process.exit(0);
}

function resolveGcpProject(): string {
  if (process.env.GOOGLE_CLOUD_PROJECT) return process.env.GOOGLE_CLOUD_PROJECT;
  if (process.env.GCP_PROJECT_ID) return process.env.GCP_PROJECT_ID;
  const fromGcloud = execSync('gcloud config get-value project', { encoding: 'utf8' }).trim();
  if (!fromGcloud || fromGcloud === '(unset)') {
    throw new Error('GOOGLE_CLOUD_PROJECT が未設定です（または gcloud config set project <ID>）');
  }
  return fromGcloud;
}

function accessToken(): string {
  if (process.env.GOOGLE_ACCESS_TOKEN) return process.env.GOOGLE_ACCESS_TOKEN;
  return execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
}

async function generateSelftest(job: Asset): Promise<Buffer> {
  const [w, h] =
    job.aspect === '16:9'
      ? [1280, 720]
      : job.aspect === '9:16'
        ? [720, 1280]
        : job.aspect === '3:4'
          ? [768, 1024]
          : job.aspect === '4:3'
            ? [1024, 768]
            : [1024, 1024];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0A332C"/><stop offset="100%" stop-color="#0F5C4D"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <ellipse cx="${w * 0.5}" cy="${h * 0.48}" rx="${Math.min(w, h) * 0.28}" ry="${Math.min(w, h) * 0.1}" fill="#CBD5E1"/>
    <path d="M ${w * 0.1} ${h * 0.68} Q ${w * 0.5} ${h * 0.62} ${w * 0.9} ${h * 0.68}" fill="none" stroke="#38BDF8" stroke-width="6"/>
  </svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function generateGeminiImage(job: Asset): Promise<Buffer> {
  let url: string;
  let headers: Record<string, string>;

  if (provider === 'gemini') {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY が未設定です');
    url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    headers = { 'Content-Type': 'application/json', 'x-goog-api-key': key };
  } else {
    const project = resolveGcpProject();
    const loc = process.env.GOOGLE_CLOUD_REGION ?? 'global';
    const host = loc === 'global' ? 'aiplatform.googleapis.com' : `${loc}-aiplatform.googleapis.com`;
    url = `https://${host}/v1/projects/${project}/locations/${loc}/publishers/google/models/${model}:generateContent`;
    headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken()}` };
  }

  const parts: Record<string, unknown>[] = [];
  if (REF) {
    const refBuf = await sharp(readFileSync(REF)).png().toBuffer();
    parts.push({ inlineData: { mimeType: 'image/png', data: refBuf.toString('base64') } });
    parts.push({
      text: 'Use the attached image ONLY as a color-temperature and visual-clarity reference (cool-neutral daylight, clean digital finish, no warm sepia/paper texture). Create the new subject described below.',
    });
  }
  parts.push({ text: job.prompt });

  const body = JSON.stringify({
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: job.aspect },
    },
  });

  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { method: 'POST', headers, body });
    if (res.status === 429 || res.status >= 500) {
      const wait = 8000 * attempt;
      console.log(`  HTTP ${res.status} → ${wait / 1000}秒待って再試行`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] }; finishReason?: string }[];
      error?: { message: string };
    };
    if (!res.ok) throw new Error(`HTTP ${res.status} ${json.error?.message ?? ''}`);
    const img = json.candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data)?.inlineData?.data;
    if (!img) throw new Error(`画像が返ってきませんでした（${json.candidates?.[0]?.finishReason ?? '不明'}）`);
    return Buffer.from(img, 'base64');
  }
  throw new Error('再試行上限に達しました');
}

async function generate(job: Asset): Promise<Buffer> {
  if (SELFTEST) return generateSelftest(job);
  return generateGeminiImage(job);
}

type Manifest = Record<Kind, string[]>;
const manifest: Manifest = {
  icon: [],
  site: [],
  sns: [],
  highlight: [],
  common: [],
  ...(JSON.parse(readFileSync(MANIFEST, 'utf8')) as Partial<Manifest>),
};
const record = (k: Kind, key: string) => {
  if (!manifest[k].includes(key)) manifest[k].push(key);
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
};

async function runDerivatives() {
  const rawBrand = join(RAW, 'icon-brand-mark.png');
  const brandWebp = join(BASE_OUT, 'public/art/icon/brand-mark.webp');
  let masterBuf: Buffer | undefined;
  if (!SELFTEST && existsSync(rawBrand)) {
    masterBuf = readFileSync(rawBrand);
  } else if (existsSync(brandWebp)) {
    masterBuf = await sharp(brandWebp).png().toBuffer();
  }

  if (masterBuf) {
    const iconFiles = await deriveBrandIcons(masterBuf, BASE_OUT);
    console.log(`[derive:icons] ${iconFiles.length}件: ${iconFiles.join(', ')}`);
  }

  const sharedFiles = await deriveSharedAssets(BASE_OUT);
  if (sharedFiles.length > 0) {
    console.log(`[derive:shared] ${sharedFiles.length}件: ${sharedFiles.join(', ')}`);
  }

  if (!flag('no-compose')) {
    try {
      const composed = await composeBrandedSns(BASE_OUT);
      if (composed.length > 0) console.log(`[compose:sns] ${composed.length}件: ${composed.join(', ')}`);
    } catch (e) {
      console.warn(`[compose:sns] スキップ: ${(e as Error).message}`);
    }
  }
}

async function main() {
  if (flag('derive-only')) {
    await runDerivatives();
    return;
  }

  let ok = 0;
  for (const a of todo) {
    process.stdout.write(`[${a.kind}] ${a.key} ... `);
    try {
      const png = await generate(a);
      if (!SELFTEST) writeFileSync(join(RAW, `${a.kind}-${a.key}.png`), png);
      const dest = outPath(a);
      mkdirSync(dirname(dest), { recursive: true });
      const pipeline = sharp(png).resize(a.w, a.h, {
        fit: 'cover',
        position: a.position ?? 'centre',
        kernel: 'lanczos3',
      });
      if (a.format === 'webp') {
        await pipeline.webp({ quality: 86, alphaQuality: 90 }).toFile(dest);
      } else {
        await pipeline.png({ compressionLevel: 9 }).toFile(dest);
      }
      record(a.kind, a.key);
      ok++;
      console.log(`ok -> ${a.out}`);
    } catch (e) {
      console.log(`失敗: ${(e as Error).message}`);
    }
  }

  await runDerivatives();
  console.log(`完了 ${ok}/${todo.length}。`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
