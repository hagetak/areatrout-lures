/**
 * Playwright で透過 PNG のテキストオーバーレイ（フック・テロップ・字幕・ルアーラベル）を生成する。
 * FFmpeg の drawtext より日本語カーニング（palt）・角丸の行密着座布団・滑らかな上部グラデーションが綺麗に出る。
 */
import path from 'node:path';
import { chromium } from 'playwright-core';
import { balanceTwoLines, ShortVideoPlan, splitCaptions, splitSpan, TELOP_MAX, wrapTelop } from '../../lib/shortVideo';
import { LAYOUT, PARTS_DIR, SITE, W } from './config';
import { chromePath } from './media';

export interface OverlayItem {
  file: string;
  y: number;
  start?: number;
  end?: number;
  isLast?: boolean;
}

const FONT_STACK = "'Noto Sans CJK JP', 'Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
/** ビューポートは固定サイズに保ち clip で切り抜く（setViewportSize の連続呼び出しによる Chromium コンポジタ崩れを防ぐ） */
const VIEWPORT_H = 320;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function pageShell(w: number, h: number, body: string): string {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${VIEWPORT_H}px;
    background: transparent;
    overflow: hidden;
    font-family: ${FONT_STACK};
    font-feature-settings: "palt" 1;
    -webkit-font-smoothing: antialiased;
  }
  #root {
    width: ${w}px;
    height: ${h}px;
    overflow: hidden;
  }
</style>
</head>
<body><div id="root">${body}</div></body>
</html>`;
}

function headerHtml(hookLines: string[]): string {
  const twoLines = hookLines.length > 1;
  const size = twoLines ? 44 : 50;
  const lines = hookLines.map(escapeHtml).join('<br />');
  return pageShell(
    W,
    LAYOUT.headerH,
    `<div style="
      width: 100%;
      height: 100%;
      background: linear-gradient(180deg, rgba(4, 16, 14, 0.94) 0%, rgba(4, 16, 14, 0.86) 56%, rgba(4, 16, 14, 0.42) 82%, rgba(4, 16, 14, 0) 100%);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 32px 96px 0;
      text-align: center;
    ">
      <div style="
        display: inline-block;
        padding: 5px 18px;
        border-radius: 999px;
        background: rgba(6, 22, 19, 0.72);
        color: #34D399;
        font-size: 24px;
        font-weight: 700;
        letter-spacing: 0.04em;
        margin-bottom: 12px;
      ">${escapeHtml(SITE.name)}</div>
      <div style="
        color: #F4FAF8;
        font-size: ${size}px;
        font-weight: 800;
        line-height: 1.28;
        letter-spacing: 0.02em;
        text-shadow: 0 3px 16px rgba(0, 0, 0, 0.78), 0 1px 4px rgba(0, 0, 0, 0.92);
        max-width: 880px;
      ">${lines}</div>
    </div>`
  );
}

function telopHtml(text: string): string {
  return pageShell(
    W,
    LAYOUT.telopH,
    `<div style="
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 110px;
    ">
      <div style="
        display: inline-block;
        padding: 10px 26px;
        border-radius: 14px;
        background: rgba(6, 20, 18, 0.90);
        color: #FCD34D;
        font-size: 38px;
        font-weight: 800;
        line-height: 1.25;
        letter-spacing: 0.02em;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.36);
        white-space: nowrap;
      ">${escapeHtml(text)}</div>
    </div>`
  );
}

function captionHtml(lines: string[]): string {
  const html = lines.map(escapeHtml).join('<br />');
  return pageShell(
    W,
    LAYOUT.captionH,
    `<div style="
      width: 100%;
      height: 100%;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding: 14px 110px 0;
      text-align: center;
    ">
      <div style="max-width: ${LAYOUT.maxTextW}px; line-height: 1.68;">
        <span style="
          display: inline;
          background: rgba(6, 20, 18, 0.90);
          color: #F4FAF8;
          font-size: 40px;
          font-weight: 700;
          letter-spacing: 0.02em;
          padding: 8px 22px;
          border-radius: 12px;
          box-decoration-break: clone;
          -webkit-box-decoration-break: clone;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.34);
        ">${html}</span>
      </div>
    </div>`
  );
}

function lureCaptionHtml(text: string): string {
  return pageShell(
    W,
    LAYOUT.lureCaptionH,
    `<div style="
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 96px;
    ">
      <div style="
        display: inline-block;
        padding: 8px 20px;
        border-radius: 999px;
        background: rgba(6, 20, 18, 0.82);
        color: #E2F1EC;
        font-size: 24px;
        font-weight: 600;
        letter-spacing: 0.02em;
        white-space: nowrap;
      ">${escapeHtml(text)}</div>
    </div>`
  );
}

/**
 * 1本分のテキストオーバーレイ PNG をまとめて生成する（固定ビューポート＋clip で高速かつ安定出力）。
 */
export async function renderTextOverlays(opts: {
  plan: ShortVideoPlan;
  spans: [number, number][];
  lureCaptions: (string | undefined)[];
  prefix: string;
}): Promise<OverlayItem[]> {
  const { plan, spans, lureCaptions, prefix } = opts;
  const items: OverlayItem[] = [];
  const browser = await chromium.launch({ executablePath: chromePath() });
  try {
    const page = await browser.newPage({ viewport: { width: W, height: VIEWPORT_H }, deviceScaleFactor: 1 });
    const renderPng = async (name: string, height: number, html: string): Promise<string> => {
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const file = path.join(PARTS_DIR, `${prefix}-${name}.png`);
      await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: W, height } });
      return file;
    };

    // 1. 上部グラデーション＋サイト名＋フック（動画全体で常時表示。2行時は自然な文節で折り返す）
    const rawHook = wrapTelop(plan.hook, 13, 99);
    const hookLines = rawHook.length === 2 ? balanceTwoLines(plan.hook, 13) : wrapTelop(plan.hook, 13, 2);
    items.push({ file: await renderPng('header', LAYOUT.headerH, headerHtml(hookLines)), y: 0 });

    // 2. ルアー画像ビートの小さなルアー名＋スペックラベル（画像がある場合のみ）
    for (let i = 0; i < plan.scenes.length; i++) {
      const cap = lureCaptions[i];
      if (!cap) continue;
      const [s, e] = spans[i];
      items.push({
        file: await renderPng(`lure-${i}`, LAYOUT.lureCaptionH, lureCaptionHtml(cap)),
        y: LAYOUT.lureCaptionY,
        start: s,
        end: e,
        isLast: i === plan.scenes.length - 1,
      });
    }

    // 3. ビートごとの要点テロップ（枠なしのタイトな角丸座布団。図解カードはカード自体に見出しを持つため省略する）
    for (let i = 0; i < plan.scenes.length; i++) {
      if (plan.scenes[i].source.kind === 'card') continue;
      const text = plan.scenes[i].telop?.trim();
      if (!text) continue;
      const label = wrapTelop(text, TELOP_MAX, 1)[0];
      const [s, e] = spans[i];
      items.push({
        file: await renderPng(`telop-${i}`, LAYOUT.telopH, telopHtml(label)),
        y: LAYOUT.telopY,
        start: s,
        end: e,
        isLast: i === plan.scenes.length - 1,
      });
    }

    // 4. 読み上げに同期した字幕（行密着の角丸座布団）
    let capIdx = 0;
    for (let i = 0; i < plan.scenes.length; i++) {
      const [s, e] = spans[i];
      const chunks = splitCaptions(plan.scenes[i].line, LAYOUT.captionWidth);
      const chunkSpans = splitSpan(chunks.map((c) => c.join('')), s, e);
      const isLastScene = i === plan.scenes.length - 1;
      for (let j = 0; j < chunks.length; j++) {
        const [cs, ce] = chunkSpans[j];
        items.push({
          file: await renderPng(`cap-${capIdx++}`, LAYOUT.captionH, captionHtml(chunks[j])),
          y: LAYOUT.captionY,
          start: cs,
          end: ce,
          isLast: isLastScene && j === chunks.length - 1,
        });
      }
    }
  } finally {
    await browser.close();
  }
  return items;
}
