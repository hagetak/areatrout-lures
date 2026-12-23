/**
 * ffmpeg での合成:
 * - 各ビートの映像を 1080×1920 フルブリード（縦一杯・枠なし・下部の色段差なし）で描画する
 * - テキスト類（フック・ルアーラベル・テロップ・字幕）は Playwright で生成した透過 PNG を重ねる
 * - 画面上端に 4px の極細プログレスバー（清流エメラルド）、音声は BGM サイドチェーンダッキング＋-14 LUFS 正規化を適用する
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ShortVideoPlan } from '../../lib/shortVideo';
import { BGM_FADE_OUT, BGM_VOLUME, ENABLE_SE, FPS, H, LAYOUT, PAN_PX_PER_SEC, SE_DIR, SE_VOLUME, SITE, W } from './config';
import type { SeEvent } from './audio';
import { type CardRenderer, createCardRenderer } from './cards';
import { ffmpeg } from './ffmpeg';
import type { ClipSource } from './media';
import { renderTextOverlays } from './overlay';

const encodeArgs = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an'];

/** 境界フレーム（t === end）で前後2つのテキストが同時に描画されないよう、最終要素以外は半開区間 [start, end) にする */
function enableExpr(start: number, end: number, isLast: boolean): string {
  const s = start.toFixed(3);
  const e = end.toFixed(3);
  return isLast ? `gte(t,${s})*lte(t,${e})` : `gte(t,${s})*lt(t,${e})`;
}

/**
 * ビート1つ分のフルブリード映像（1080×1920、指定の長さ）を作る。
 * - card: データ図解テンプレート（静止 PNG または Playwright コマ送りアニメーション）
 * - page: 等倍撮影した画面を画面いっぱいに表示（pan !== false ならごく緩やかに下に送る）
 * - image: 元画像をぼかし暗くした全面背景＋中央上段に角丸・ソフトシャドウ付きルアー画像を自然に浮かせる
 * - video: 全面にクロップしてループ再生（overlay があれば中央上段に枠なしで浮かせる）
 */
export async function renderSceneClip(input: ClipSource, dur: number, out: string, cardRenderer?: CardRenderer): Promise<void> {
  if (input.kind === 'card') {
    const owned = !cardRenderer;
    const renderer = cardRenderer ?? createCardRenderer();
    try {
      await renderer.render(input.card, dur, out, input.cardImages);
    } finally {
      if (owned) await renderer.close();
    }
    return;
  }

  const d = dur.toFixed(3);
  const frames = String(Math.ceil(dur * FPS));
  const heroCenterY = input.caption
    ? Math.round((LAYOUT.heroTop + (LAYOUT.lureCaptionY - 10)) / 2)
    : Math.round((LAYOUT.heroTop + LAYOUT.heroBottom) / 2);

  if (input.kind === 'page') {
    const cropY = input.pan === false ? '0' : `'min(ih-${H},${PAN_PX_PER_SEC}*max(0,t-0.8))'`;
    const vf = `scale=${W}:-2,pad=${W}:'max(ih,${H})':0:0:color=${SITE.colors.bg},crop=${W}:${H}:0:${cropY},setsar=1`;
    await ffmpeg(['-loop', '1', '-framerate', String(FPS), '-t', d, '-i', input.file, '-vf', vf, '-frames:v', frames, ...encodeArgs, out]);
    return;
  }

  if (input.kind === 'image') {
    // fullbleed: ポンド背景・水中テクスチャ等を縦9:16全面にすっきり表示（微パン付き）。overlay があれば中央上段に浮かせる
    if (input.renderMode === 'fullbleed') {
      const padW = W + 44;
      const padH = H + 78;
      // cards.ts の深緑ダークトーン（#05110F〜#0F5C4D）と明度差が出すぎないよう控えめに落ち着かせる
      const dim = input.overlay ? -0.16 : -0.10;
      const panFilter =
        `scale=${padW}:${padH}:force_original_aspect_ratio=increase,` +
        `crop=${W}:${H}:'(iw-${W})/2':'min(ih-${H},max(0,(ih-${H})/2-18+6*t))',` +
        `eq=brightness=${dim}:saturation=1.02,setsar=1`;
      if (!input.overlay) {
        await ffmpeg([
          '-loop', '1', '-framerate', String(FPS), '-t', d, '-i', input.file,
          '-vf', panFilter,
          '-frames:v', frames,
          ...encodeArgs,
          out,
        ]);
        return;
      }
      const graph = [
        `[0:v]${panFilter}[bg]`,
        `[1:v]format=rgba,fade=in:st=0.08:d=0.25:alpha=1[ov]`,
        `[bg][ov]overlay=(W-w)/2:'${heroCenterY}-h/2+4*sin(2*PI*t/4)':shortest=1,format=yuv420p[v]`,
      ].join(';');
      await ffmpeg([
        '-loop', '1', '-framerate', String(FPS), '-t', d, '-i', input.file,
        '-loop', '1', '-framerate', String(FPS), '-t', d, '-i', input.overlay,
        '-filter_complex', graph,
        '-map', '[v]',
        '-frames:v', frames,
        ...encodeArgs,
        out,
      ]);
      return;
    }

    const fg = input.floating ?? input.file;
    // 背景のガウスぼかしは1フレームだけ計算してから複製する（毎フレーム処理より圧倒的に速い）
    const graph = [
      `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=36,eq=brightness=-0.18:saturation=1.20,` +
        `loop=loop=-1:size=1:start=0,setpts=N/(${FPS}*TB),trim=duration=${d},setsar=1[bg]`,
      `[1:v]format=rgba,fade=in:st=0.05:d=0.25:alpha=1[fg]`,
      `[bg][fg]overlay=(W-w)/2:'${heroCenterY}-h/2+5*sin(2*PI*t/4)':shortest=1,format=yuv420p[v]`,
    ].join(';');
    await ffmpeg([
      '-i', input.file,
      '-loop', '1', '-framerate', String(FPS), '-t', d, '-i', fg,
      '-filter_complex', graph,
      '-map', '[v]',
      '-frames:v', frames,
      ...encodeArgs,
      out,
    ]);
    return;
  }

  // video
  const bgFilter = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},setsar=1`;
  if (!input.overlay) {
    await ffmpeg(['-stream_loop', '-1', '-t', d, '-i', input.file, '-vf', bgFilter, '-frames:v', frames, ...encodeArgs, out]);
    return;
  }
  const graph = [
    `[0:v]${bgFilter},eq=brightness=-0.10:saturation=1.05[bg]`,
    `[1:v]format=rgba,fade=in:st=0.10:d=0.30:alpha=1[ov]`,
    `[bg][ov]overlay=(W-w)/2:'${heroCenterY}-h/2+4*sin(2*PI*t/4)':shortest=1,format=yuv420p[v]`,
  ].join(';');
  await ffmpeg([
    '-stream_loop', '-1', '-t', d, '-i', input.file,
    '-loop', '1', '-framerate', String(FPS), '-t', d, '-i', input.overlay,
    '-filter_complex', graph,
    '-map', '[v]',
    '-frames:v', frames,
    ...encodeArgs,
    out,
  ]);
}

export async function composeVideo(opts: {
  plan: ShortVideoPlan;
  clips: string[];
  spans: [number, number][];
  lureCaptions: (string | undefined)[];
  round: number;
  audioPath: string;
  bgmPath?: string;
  silenceBreaks?: [number, number][];
  seEvents?: SeEvent[];
  total: number;
  outPath: string;
}): Promise<void> {
  const { plan, clips, spans, lureCaptions, round, audioPath, bgmPath, silenceBreaks = [], seEvents = [], total, outPath } = opts;
  const n = clips.length;
  const overlayItems = await renderTextOverlays({ plan, spans, lureCaptions, prefix: `ov-${round}` });
  const activeSe = ENABLE_SE
    ? seEvents
        .map((ev) => ({ ...ev, file: path.join(SE_DIR, `${ev.se}.mp3`) }))
        .filter((ev) => existsSync(ev.file))
    : [];

  const audioInputs = ['-i', audioPath];
  if (bgmPath) audioInputs.push('-stream_loop', '-1', '-i', bgmPath);
  const seStart = n + (bgmPath ? 2 : 1);
  const seInputs = activeSe.flatMap((ev) => ['-i', ev.file]);
  const ovStart = seStart + activeSe.length;
  const overlayInputs = overlayItems.flatMap((ov) => ['-i', ov.file]);

  const filters: string[] = [`${clips.map((_, i) => `[${i}:v]`).join('')}concat=n=${n}:v=1:a=0[v0]`];
  let vLabel = 'v0';
  for (const [k, ov] of overlayItems.entries()) {
    const next = `v${k + 1}`;
    const enable =
      ov.start !== undefined && ov.end !== undefined ? `:enable='${enableExpr(ov.start, ov.end, Boolean(ov.isLast))}'` : '';
    filters.push(`[${vLabel}][${ovStart + k}:v]overlay=0:${ov.y}:eof_action=repeat${enable}[${next}]`);
    vLabel = next;
  }

  // 上端に 4px の極細プログレスバーを重ねる（清流エメラルド）
  const durStr = Math.max(0.1, total).toFixed(3);
  filters.push(
    `[${vLabel}]drawbox=x=0:y=0:w=iw:h=${LAYOUT.progressBarH}:color=white@0.16:t=fill,` +
      `drawbox=x=0:y=0:w='iw*min(1,t/${durStr})':h=${LAYOUT.progressBarH}:color=${SITE.colors.accent2}@0.92:t=fill[vout]`
  );

  // 音声: ナレーション＋BGM（サイドチェーンダッキング＆無音ブレイク時のミュート）＋SE → -14 LUFS 正規化
  const mixInputs: string[] = [];
  if (bgmPath) {
    filters.push(`[${n}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=0:${durStr},asetpts=PTS-STARTPTS[nar_raw]`);
    filters.push(`[nar_raw]asplit=2[nar_mix][nar_sc]`);
    const breakMute =
      silenceBreaks.length > 0
        ? `,volume=volume=0:enable='${silenceBreaks.map(([s, e]) => `between(t,${s.toFixed(3)},${e.toFixed(3)})`).join('+')}'`
        : '';
    filters.push(
      `[${n + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${durStr},asetpts=PTS-STARTPTS,` +
        `volume=${BGM_VOLUME},afade=t=out:st=${Math.max(0, total - BGM_FADE_OUT).toFixed(2)}:d=${BGM_FADE_OUT}${breakMute}[bgm_vol]`
    );
    filters.push(`[bgm_vol][nar_sc]sidechaincompress=threshold=0.025:ratio=4:attack=25:release=280[bgm_duck]`);
    mixInputs.push('[nar_mix]', '[bgm_duck]');
  } else {
    filters.push(`[${n}:a]aformat=sample_rates=48000:channel_layouts=stereo,apad,atrim=0:${durStr},asetpts=PTS-STARTPTS[nar_mix]`);
    mixInputs.push('[nar_mix]');
  }

  for (const [k, ev] of activeSe.entries()) {
    const ms = Math.max(0, Math.round(ev.time * 1000));
    const delay = ms > 0 ? `,adelay=${ms}|${ms}` : '';
    filters.push(
      `[${seStart + k}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${SE_VOLUME}${delay},apad,atrim=0:${durStr},asetpts=PTS-STARTPTS[se${k}]`
    );
    mixInputs.push(`[se${k}]`);
  }

  if (mixInputs.length === 1) {
    filters.push(`${mixInputs[0]}loudnorm=I=-14:TP=-1.5:LRA=11[aout]`);
  } else {
    filters.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`);
  }

  await ffmpeg([
    ...clips.flatMap((c) => ['-i', c]),
    ...audioInputs,
    ...seInputs,
    ...overlayInputs,
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-t', total.toFixed(2),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
    outPath,
  ]);
}

/** 検査用の縮小版（Gemini に送る。小さいほど速く安い。文字の読みやすさは判断できる大きさを保つ） */
export async function makeQaProxy(input: string, out: string): Promise<void> {
  await ffmpeg(['-i', input, '-vf', 'scale=540:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', out]);
}
