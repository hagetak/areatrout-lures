/**
 * 素材の準備: サイトのページのフルブリード撮影、添付・ライブラリ・サイト内の素材の取得・余白トリム・浮かせ処理、Veo の生成（と使い回し）、BGM。
 */
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';
import { chromium, type Page } from 'playwright-core';
import sharp from 'sharp';
import { bgmCredit, CardSpec, isAllowedMediaUrl, resolveBgmChoice, ShortVideoPlan, VideoScene } from '../../lib/shortVideo';
import { BASE_URL, BGM_DIR, env, FIXTURE, GCS_BUCKET, GITHUB_TOKEN, ISSUE_NUMBER, lureCaptionForImage, MAX_MEDIA_BYTES, PARTS_DIR, SITE, VEO_MODEL, videoAssetByPath } from './config';
import { downloadGs, existsGs, LibraryItem, uploadGs, veo } from './gcp';
import { withRetry } from '../../lib/retry';
import { ffmpeg, probe } from './ffmpeg';

export type ClipSource =
  | {
      file: string;
      kind: 'page' | 'image' | 'video';
      /** image のとき、角丸＋ドロップシャドウ付きで中央に浮かせる前景 PNG */
      floating?: string;
      /** image のときの描画モード（fullbleed: 全面表示＋微パン / float: ぼかし背景＋中央角丸浮かせ） */
      renderMode?: 'fullbleed' | 'float';
      overlay?: string;
      /** page のとき、ゆっくり下にパンするか（既定 true。false なら静止表示） */
      pan?: boolean;
      /** image のとき、ルアー画像の下に添えるルアー名＋スペックのラベル */
      caption?: string;
    }
  | {
      kind: 'card';
      card: CardSpec;
      cardImages?: { left?: string; right?: string };
      caption?: undefined;
    };

// ---------------------------------------------------------------------------
// サイトのページ

export function chromePath(): string {
  const candidates = [
    env('CHROME_PATH'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Chrome が見つかりません。CHROME_PATH で指定してください');
  return found;
}

/**
 * 動画撮影の邪魔になる要素を隠す:
 * - サイト共通の AppBar・フッター・パンくずリスト・アフィリエイト注記（ルアー/メーカー詳細の <h1> ヘッダーは残す）
 * - 上部フック帯の下（CSS 128px = 出力 256px）から本文が始まるよう body に余白を足し、主役が上部フックと被らないようにする
 */
async function hideOverlays(page: Page): Promise<void> {
  await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const consent = /cookie|consent|gdpr|同意|クッキー/i;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('header, footer, nav[aria-label*="breadcrumb" i], .MuiBreadcrumbs-root'))) {
      if (el.tagName === 'HEADER' && !el.classList.contains('MuiAppBar-root') && (el.querySelector('h1') || el.closest('main, article'))) continue;
      if (el.tagName === 'FOOTER' && el.closest('main, article')) continue;
      el.style.setProperty('display', 'none', 'important');
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const st = getComputedStyle(el);
      if (st.position === 'fixed' || st.position === 'sticky') {
        const r = el.getBoundingClientRect();
        const large = r.width * r.height > vw * vh * 0.25;
        const bottomBar = r.bottom >= vh - 2 && r.top > vh * 0.5;
        const text = `${el.id} ${el.className} ${el.getAttribute('aria-label') ?? ''} ${(el.textContent ?? '').slice(0, 200)}`;
        if (large || bottomBar || consent.test(text)) el.style.setProperty('display', 'none', 'important');
      }
      if ((el.tagName === 'P' || el.tagName === 'SPAN' || el.tagName === 'DIV') && el.children.length === 0 && /Amazonのアソシエイトとして/.test(el.textContent ?? '')) {
        el.style.setProperty('display', 'none', 'important');
      }
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [aria-modal="true"], .MuiBackdrop-root'))) {
      el.style.setProperty('display', 'none', 'important');
    }
    const container = document.querySelector<HTMLElement>('main, .MuiContainer-root');
    if (container) container.style.setProperty('padding-top', '12px', 'important');
    document.body.style.setProperty('padding-top', '128px', 'important');
    document.documentElement.style.setProperty('overflow', 'auto', 'important');
    document.body.style.setProperty('overflow', 'auto', 'important');
  });
}

/**
 * 見出し（focus）を探し、上部フック帯のすぐ下（CSS 130px = 出力 260px）に来るスクロール量を返す。
 * 見つからなければ undefined。枠線は付けず自然なページ表示のまま位置合わせする。
 */
async function findFocusY(page: Page, focus: string): Promise<number | undefined> {
  // 注意: ブラウザ内で実行する関数の中では、名前付きの関数（const f = () => ...）を作らない。
  // tsx（esbuild）が補助関数 __name を差し込み、ブラウザ側で「__name is not defined」になる
  return page.evaluate((f) => {
    const want = f.replace(/\s+/g, '').toLowerCase();
    const candidates = Array.from(document.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,legend,label,[role="heading"],p,span,div,button'))
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el, text: (el.textContent ?? '').replace(/\s+/g, '').toLowerCase() }))
      .filter((c) => c.text.includes(want) && c.text.length <= want.length + 40);
    candidates.sort((a, b) => {
      const ha = /^H\d$/.test(a.el.tagName) ? 0 : 1;
      const hb = /^H\d$/.test(b.el.tagName) ? 0 : 1;
      return ha - hb || a.text.length - b.text.length;
    });
    const el = candidates[0]?.el;
    if (!el) return undefined;
    return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - 130));
  }, focus);
}

/**
 * ページのビートごとに、見出し（focus）または指定の位置までスクロールしてフルブリード撮影する（slide_1.png〜）。
 * 1080×1920 動画に等倍フィットする 540×1080 × 2倍（= 1080×2160、パン用余白 240px 付き）で撮影する。
 */
export async function captureSlides(scenes: VideoScene[], notes: string[]): Promise<Map<number, string>> {
  const shots = new Map<number, string>();
  const targets = scenes.flatMap((s, i) => (s.source.kind === 'page' ? [{ i, path: s.source.path, focus: s.focus, extra: s.scrollY ?? 0 }] : []));
  if (targets.length === 0) return shots;
  const browser = await chromium.launch({ executablePath: chromePath() });
  try {
    const page = await browser.newPage({ viewport: { width: 540, height: 1080 }, deviceScaleFactor: 2 });
    await page.route(/googlesyndication|doubleclick|adtrafficquality|googletagmanager|google-analytics/, (r) => r.abort());
    let current = '';
    for (const t of targets) {
      if (t.path !== current) {
        await page.goto(`${BASE_URL}${t.path}`, { waitUntil: 'load', timeout: 30000 });
        await hideOverlays(page);
        current = t.path;
      }
      let base = 0;
      if (t.focus) {
        const y = await findFocusY(page, t.focus);
        if (y === undefined) notes.push(`ビート${t.i + 1}: ${t.path} に「${t.focus}」が見つからないため、ページの先頭を見せました`);
        else base = y;
      }
      // 目的の位置まで少しずつスクロールし、遅延読み込みの画像を読み込ませる
      await page.evaluate(async (target) => {
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        const to = Math.min(target, max);
        for (let y = 0; y <= to; y += 300) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 100));
        }
        window.scrollTo(0, to);
        await new Promise((r) => setTimeout(r, 600));
      }, base + t.extra);
      await hideOverlays(page);
      const file = path.join(PARTS_DIR, `slide_${t.i + 1}.png`);
      await page.screenshot({ path: file });
      shots.set(t.i, file);
    }
  } finally {
    await browser.close();
  }
  return shots;
}

// ---------------------------------------------------------------------------
// 添付・ライブラリ・サイト内の素材

const tooLarge = () => new Error('素材が大きすぎます（300MB まで）');

/** 添付ファイル・バケット内・サイト内の素材を取得する（大きさの上限つき） */
export async function downloadMedia(url: string, out: string): Promise<void> {
  if (url.startsWith('/images/') || url.startsWith('/art/')) {
    const subDir = url.startsWith('/images/') ? 'images' : 'art';
    const local = path.join(process.cwd(), 'public', url);
    if (!local.startsWith(path.join(process.cwd(), 'public', subDir) + path.sep) || !existsSync(local)) {
      throw new Error(`サイト内に ${url} がありません`);
    }
    // WebP は一部環境の ffmpeg `-loop 1` で相性問題が出るため、PNG に正規化して渡す
    if (local.toLowerCase().endsWith('.webp')) {
      await sharp(local).png().toFile(out);
    } else {
      await fs.copyFile(local, out);
    }
    return;
  }
  if (url.startsWith('gs://')) return downloadGs(url, out);
  let res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(120000) });
  if (!res.ok && GITHUB_TOKEN) {
    res = await fetch(url, { redirect: 'follow', headers: { Authorization: `Bearer ${GITHUB_TOKEN}` }, signal: AbortSignal.timeout(120000) });
  }
  if (!res.ok || !res.body) throw new Error(`素材を取得できませんでした（HTTP ${res.status}）`);
  const type = res.headers.get('content-type') ?? '';
  if (!/^(image|video|audio)\/|application\/octet-stream/.test(type)) throw new Error(`画像・動画・音声ではありません（${type}）`);
  if (Number(res.headers.get('content-length') ?? 0) > MAX_MEDIA_BYTES) throw tooLarge();
  let size = 0;
  const body = Readable.fromWeb(res.body as unknown as WebReadableStream);
  body.on('data', (c: Buffer) => {
    size += c.length;
    if (size > MAX_MEDIA_BYTES) body.destroy(tooLarge());
  });
  await pipeline(body, createWriteStream(out));
}

/** 動作確認用の素材を ffmpeg で作る */
export async function fixtureMedia(kind: string, out: string): Promise<void> {
  if (kind === 'fixture:image') await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=1600x1200', '-frames:v', '1', '-update', '1', '-c:v', 'png', '-f', 'image2', out]);
  else if (kind === 'fixture:video') await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30', '-t', '3', '-pix_fmt', 'yuv420p', '-f', 'mp4', out]);
  else await ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '4', '-c:a', 'libmp3lame', '-f', 'mp3', out]);
}

async function fetchMedia(url: string, out: string): Promise<void> {
  if (FIXTURE && url.startsWith('fixture:')) await fixtureMedia(url, out);
  else await downloadMedia(url, out);
}

// ---------------------------------------------------------------------------
// Veo（生成した映像はライブラリに保存して使い回す）

export function veoLibraryName(prompt: string): string {
  const hash = createHash('sha256').update(`${VEO_MODEL}|${prompt}|${SITE.veoStyle}`).digest('hex').slice(0, 12);
  const slug = prompt.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 6).join('-').slice(0, 40) || 'clip';
  return `assets/broll/veo-${slug}-${hash}.mp4`;
}

export function reuseCachedVeo(scenes: VideoScene[], library: LibraryItem[], notes: string[]): VideoScene[] {
  if (!GCS_BUCKET) return scenes;
  const urls = new Set(library.map((l) => l.url));
  return scenes.map((s, i) => {
    if (s.source.kind !== 'veo') return s;
    const url = `gs://${GCS_BUCKET}/${veoLibraryName(s.source.prompt)}`;
    if (!urls.has(url)) return s;
    notes.push(`ビート${i + 1}: 以前生成した Veo の映像を使い回しました（生成の費用なし）`);
    return { ...s, source: { kind: 'media', url } };
  });
}

async function generateVeo(prompt: string, description: string | undefined, outPath: string): Promise<void> {
  let op = await withRetry('Veo の生成', () =>
    veo().models.generateVideos({
      model: VEO_MODEL,
      prompt: `${prompt}. ${SITE.veoStyle}. Vertical 9:16, no text, no logos, no watermark, no people's faces.`,
      config: { aspectRatio: '9:16', numberOfVideos: 1, durationSeconds: 8, generateAudio: false },
    })
  );
  const deadline = Date.now() + 10 * 60 * 1000;
  while (!op.done) {
    if (Date.now() > deadline) throw new Error('Veo timed out');
    await new Promise((r) => setTimeout(r, 10000));
    op = await withRetry('Veo の進み具合', () => veo().operations.getVideosOperation({ operation: op }));
  }
  const video = op.response?.generatedVideos?.[0]?.video;
  if (video?.videoBytes) await fs.writeFile(outPath, Buffer.from(video.videoBytes, 'base64'));
  else if (video?.uri?.startsWith('gs://')) await downloadGs(video.uri, outPath);
  else throw new Error(`Veo returned no video: ${JSON.stringify(op.error ?? op.response).slice(0, 500)}`);
  if (GCS_BUCKET) {
    try {
      await uploadGs(outPath, veoLibraryName(prompt), 'video/mp4', {
        description: description ?? prompt.slice(0, 80),
        prompt,
        model: VEO_MODEL,
        style: SITE.veoStyle,
        createdAt: new Date().toISOString(),
        issue: ISSUE_NUMBER,
        source: 'veo',
      });
    } catch (e) {
      if ((e as { status?: number }).status !== 412) console.warn(`Veo の映像をライブラリに保存できませんでした: ${(e as Error).message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// ビートごとの素材

/**
 * 白背景の大きな余白があるルアー画像だけ、余白を安全にトリミングした PNG を返す。
 * トリム不要（暗背景など）または極端に小さくなる場合は元ファイルをそのまま返す。
 */
async function trimBrightMargins(file: string): Promise<string> {
  try {
    const img = sharp(file);
    const meta = await img.metadata();
    if (!meta.width || !meta.height) return file;
    const { data, info } = await sharp(file).ensureAlpha().resize(16, 16, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
    const corners = [0, 15, 15 * 16, 15 * 16 + 15];
    let bright = 0;
    for (const idx of corners) {
      const o = idx * info.channels;
      if (data[o + 3] > 240 && data[o] > 230 && data[o + 1] > 230 && data[o + 2] > 230) bright++;
    }
    if (bright < 3) return file;
    const trimmed = path.join(PARTS_DIR, `trimmed-${path.basename(file)}.png`);
    const out = await sharp(file).trim({ threshold: 22 }).png().toFile(trimmed);
    const areaRatio = (out.width * out.height) / (meta.width * meta.height);
    if (areaRatio >= 0.15 && areaRatio <= 0.96) return trimmed;
    return file;
  } catch {
    return file;
  }
}

/**
 * ルアー画像などを枠なし・角丸＋柔らかなドロップシャドウ付きの透過 PNG に仕上げる。
 * フルブリード背景（ぼかし画像や釣り場の動画）の上に自然に浮かせて見せるため。
 */
async function prepareFloatingLure(file: string, maxW = 840, maxH = 510): Promise<string> {
  try {
    const resized = await sharp(file)
      .ensureAlpha()
      .resize(maxW, maxH, { fit: 'inside', kernel: 'lanczos3' })
      .png()
      .toBuffer({ resolveWithObject: true });
    const w = resized.info.width;
    const h = resized.info.height;
    const r = Math.min(24, Math.floor(Math.min(w, h) / 8));
    const mask = Buffer.from(
      `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="#fff"/></svg>`
    );
    const rounded = await sharp(resized.data)
      .composite([{ input: mask, blend: 'dest-in' }])
      .png()
      .toBuffer();

    const pad = 56;
    const shadowY = 18;
    const cw = w + pad * 2;
    const ch = h + pad * 2;
    const shadowSvg = Buffer.from(
      `<svg width="${cw}" height="${ch}" xmlns="http://www.w3.org/2000/svg"><rect x="${pad}" y="${pad + shadowY}" width="${w}" height="${h}" rx="${r}" ry="${r}" fill="rgba(0,0,0,0.52)"/></svg>`
    );
    const out = path.join(PARTS_DIR, `float-${path.basename(file, path.extname(file))}-${maxW}x${maxH}.png`);
    await sharp(shadowSvg)
      .blur(20)
      .composite([{ input: rounded, left: pad, top: pad }])
      .png()
      .toFile(out);
    return out;
  } catch {
    return file;
  }
}

/**
 * 各ビートの素材をファイルにする。使えなかった素材はトップページに差し替え、notes に理由を残す。
 */
export async function prepareSources(plan: ShortVideoPlan, notes: string[], cache: Map<string, string>): Promise<ClipSource[]> {
  const fallbackTop = (i: number, why: string) => {
    notes.push(`ビート${i + 1}: 素材を使えなかったため（${why}）、トップページに差し替えました`);
    plan.scenes[i] = { ...plan.scenes[i], source: { kind: 'page', path: '/' }, focus: undefined, scrollY: 0, overlay: undefined };
  };
  const cached = async (key: string, make: (file: string) => Promise<void>) => {
    const hit = cache.get(key);
    if (hit && existsSync(hit)) return hit;
    const file = path.join(PARTS_DIR, `media-${createHash('sha256').update(key).digest('hex').slice(0, 12)}`);
    await make(file);
    cache.set(key, file);
    return file;
  };

  const results = await Promise.all(
    plan.scenes.map(async (s, i): Promise<ClipSource | undefined> => {
      let overlay: string | undefined;
      if (s.overlay) {
        try {
          overlay = await cached(`overlay:${s.overlay}`, (f) => fetchMedia(s.overlay!, f));
          if (!(await probe(overlay)).isImage) throw new Error('画像ではありません');
          const trimmed = await trimBrightMargins(overlay);
          overlay = await prepareFloatingLure(trimmed, 800, 500);
        } catch (e) {
          notes.push(`ビート${i + 1}: 重ねる画像を使えなかったため外しました（${(e as Error).message}）`);
          overlay = undefined;
        }
      }
      const src = s.source;
      if (src.kind === 'page') return undefined;
      if (src.kind === 'card') {
        const resolveCardImage = async (url?: string): Promise<string | undefined> => {
          if (!url) return undefined;
          try {
            const f = await cached(`card-img:${url}`, (dest) => fetchMedia(url, dest));
            if (!(await probe(f)).isImage) return undefined;
            return await trimBrightMargins(f);
          } catch {
            return undefined;
          }
        };
        const cardImages =
          src.card.template === 'vs-depth'
            ? {
                left: await resolveCardImage(src.card.leftImage),
                right: await resolveCardImage(src.card.rightImage),
              }
            : undefined;
        return { kind: 'card', card: src.card, cardImages };
      }
      try {
        const file =
          src.kind === 'veo'
            ? await cached(`veo:${src.prompt}`, (f) => (FIXTURE ? fixtureMedia('fixture:video', f) : generateVeo(src.prompt, src.description, f)))
            : await cached(`media:${src.url}`, (f) => fetchMedia(src.url, f));
        const info = await probe(file);
        if (!info.hasVideo) throw new Error('画像・動画として読めません');
        const assetMeta = src.kind === 'media' ? videoAssetByPath(src.url) : undefined;
        const renderMode: 'fullbleed' | 'float' = overlay ? 'fullbleed' : (assetMeta?.renderMode ?? 'float');
        const prepared = info.isImage && renderMode === 'float' ? await trimBrightMargins(file) : file;
        const caption =
          (info.isImage && src.kind === 'media' ? lureCaptionForImage(src.url) : undefined) ??
          (s.overlay ? lureCaptionForImage(s.overlay) : undefined);
        const floating =
          info.isImage && renderMode === 'float'
            ? await prepareFloatingLure(prepared, 840, caption ? 500 : 540)
            : undefined;
        return {
          file: prepared,
          kind: info.isImage ? 'image' : 'video',
          floating,
          renderMode: info.isImage ? renderMode : undefined,
          overlay,
          caption,
        };
      } catch (e) {
        fallbackTop(i, (e as Error).message);
        return undefined;
      }
    })
  );

  const shots = await captureSlides(plan.scenes, notes);
  return plan.scenes.map((s, i) => results[i] ?? { file: shots.get(i)!, kind: 'page', pan: s.pan });
}

/**
 * BGM を用意する。plan.bgm はプリセットのファイル名・曲名、または添付・バケットの URL。
 */
export async function prepareBgm(plan: ShortVideoPlan, notes: string[]): Promise<{ file: string; label: string } | undefined> {
  if (!plan.bgm) return undefined;
  const file = path.join(PARTS_DIR, 'bgm');
  try {
    if (FIXTURE && plan.bgm.startsWith('fixture:')) {
      await fixtureMedia(plan.bgm, file);
      return { file, label: '動作確認用の音' };
    }
    const choice = resolveBgmChoice(plan.bgm, SITE.bgmPresets);
    if (choice === null) return undefined;
    if (!choice) throw new Error(`「${plan.bgm}」はプリセットの曲でも、添付・バケットの URL でもありません`);
    if (choice.kind === 'preset') {
      const local = path.join(BGM_DIR, choice.preset.file);
      const remote = GCS_BUCKET ? `gs://${GCS_BUCKET}/assets/bgm/${choice.preset.file}` : undefined;
      if (existsSync(local)) await fs.copyFile(local, file);
      else if (remote && !FIXTURE && (await existsGs(remote))) await downloadGs(remote, file);
      else throw new Error(`${choice.preset.file} が assets/bgm/ に置かれていません`);
      plan.bgm = choice.preset.file;
      if (!(await probe(file)).hasAudio) throw new Error('音声が入っていません');
      return { file, label: `${bgmCredit(choice.preset)}（${choice.preset.file}）` };
    }
    if (!isAllowedMediaUrl(choice.url, GCS_BUCKET)) throw new Error('Issue の添付ファイル・指定バケットの URL ではありません');
    await fetchMedia(choice.url, file);
    if (!(await probe(file)).hasAudio) throw new Error('音声が入っていません');
    return { file, label: choice.url };
  } catch (e) {
    notes.push(`BGM を使えなかったため、BGM なしで作りました（${(e as Error).message}）`);
    plan.bgm = undefined;
    return undefined;
  }
}
