/**
 * エリアトラウトルアー図鑑向け データ図解カード（4テンプレート）を Playwright（1080×1920 固定ビューポート）で描画し、動画クリップにする。
 * - 静止カード（range-fit / summary-table）: 1枚の透過なし PNG → FFmpeg で静止クリップ化（< 1 秒）
 * - アニメーションカード（vs-depth / data-stat）: CSS アニメーションを document.getAnimations() で
 *   1.3 秒ぶん（39 フレーム @ 30fps）だけコマ送り撮影し、MJPEG パイプで FFmpeg に渡して残尺を最終フレーム保持（tpad）
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Browser, chromium, Page } from 'playwright-core';
import {
  CardActivity,
  CardBuoyancy,
  CardShape,
  CardSpec,
  DataStatCard,
  RangeFitCard,
  SummaryTableCard,
  VsDepthCard,
} from '../../lib/shortVideo';
import { FPS, H, PARTS_DIR, SITE, W } from './config';
import { ffmpeg } from './ffmpeg';
import { chromePath } from './media';

const FONT_STACK = "'Noto Sans CJK JP', 'Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', sans-serif";
const ENCODE_ARGS = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an'];
/** アニメーション部分の尺（秒）。残りの尺は最終フレームを滑らかに保持する */
const ANIM_DURATION_SEC = 1.3;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function toDataUri(filePath: string | undefined): Promise<string | undefined> {
  if (!filePath) return undefined;
  try {
    const buf = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/png';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return undefined;
  }
}

/** エリアトラウトルアー図鑑カラー（ポンドブルー×濃紺×オレ金オレンジ）の共通シェル */
function cardShell(body: string, extraCss = ''): string {
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${W}px;
    height: ${H}px;
    overflow: hidden;
    font-family: ${FONT_STACK};
    font-feature-settings: "palt" 1;
    -webkit-font-smoothing: antialiased;
    color: #F4F7FD;
    background:
      radial-gradient(ellipse 92% 48% at 50% 34%, rgba(29, 78, 137, 0.78) 0%, rgba(12, 26, 52, 0.94) 56%, #060D1C 100%),
      #060D1C;
  }
  .bg-grid {
    position: absolute;
    inset: 0;
    background-image:
      radial-gradient(rgba(191, 219, 254, 0.14) 1.5px, transparent 1.5px);
    background-size: 36px 36px;
    mask-image: radial-gradient(ellipse 88% 48% at 50% 34%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.18) 65%, transparent 100%);
    -webkit-mask-image: radial-gradient(ellipse 88% 48% at 50% 34%, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.18) 65%, transparent 100%);
    pointer-events: none;
  }
  .stage {
    position: absolute;
    top: 238px;
    left: 64px;
    right: 64px;
    height: 756px;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 24px;
  }
  .card-title {
    font-size: 36px;
    font-weight: 800;
    color: #F4F7FD;
    letter-spacing: 0.02em;
    line-height: 1.25;
  }
  .card-badge {
    flex-shrink: 0;
    padding: 7px 18px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.18);
    color: #BAE6FD;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .card-badge.amber {
    background: rgba(247, 103, 7, 0.22);
    color: #FFD8A8;
  }
  .card-badge.subtle {
    background: rgba(148, 163, 184, 0.18);
    color: #CBD5E1;
  }
  ${extraCss}
</style>
</head>
<body>
  <div class="bg-grid"></div>
  <div class="stage">${body}</div>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// 1. vs-depth（ポンドの水中断面で2つのルアーの浮力・泳層・沈下を対比するアニメーション図）

const BUOYANCY_VISUAL: Record<
  CardBuoyancy,
  {
    shortCode: string;
    targetY: number;
    startY: number;
    tiltDeg: number;
    meterPct: number;
    meterText: string;
    defaultDepth: string;
    accent: string;
    barStart: string;
    trailPath: string;
    arrowDir: 'up' | 'flat' | 'down';
  }
> = {
  floating: {
    shortCode: 'F',
    targetY: 54,
    startY: 72,
    tiltDeg: -6,
    meterPct: 24,
    meterText: '表層〜浅め（浮上）',
    defaultDepth: '0.1〜0.5m',
    accent: '#6EE7B7',
    barStart: '#10B981',
    trailPath: 'M 64 46 Q 140 72, 196 54 T 320 50',
    arrowDir: 'up',
  },
  suspending: {
    shortCode: 'SP',
    targetY: 92,
    startY: 56,
    tiltDeg: 0,
    meterPct: 50,
    meterText: '中層ステイ（漂う）',
    defaultDepth: '0.4〜0.8m',
    accent: '#7DD3FC',
    barStart: '#0284C7',
    trailPath: 'M 64 46 Q 130 92, 196 92 L 320 92',
    arrowDir: 'flat',
  },
  'slow-sinking': {
    shortCode: 'SS',
    targetY: 104,
    startY: 54,
    tiltDeg: 4,
    meterPct: 60,
    meterText: '中層キープ（ゆっくり沈む）',
    defaultDepth: '0.5〜1.0m',
    accent: '#99F6E4',
    barStart: '#14B8A6',
    trailPath: 'M 64 46 Q 132 100, 196 104 L 320 106',
    arrowDir: 'down',
  },
  sinking: {
    shortCode: 'S',
    targetY: 118,
    startY: 52,
    tiltDeg: 7,
    meterPct: 70,
    meterText: 'カウントダウンで全層（万能）',
    defaultDepth: '0.5〜1.0m',
    accent: '#FDE68A',
    barStart: '#F59E0B',
    trailPath: 'M 64 46 Q 132 108, 196 118 L 320 120',
    arrowDir: 'down',
  },
  'heavy-sinking': {
    shortCode: 'HS',
    targetY: 146,
    startY: 48,
    tiltDeg: 14,
    meterPct: 95,
    meterText: 'ボトム（素早く沈む）',
    defaultDepth: '0.8〜1.5m+',
    accent: '#FDA4AF',
    barStart: '#F43F5E',
    trailPath: 'M 64 46 Q 112 136, 196 146 L 320 148',
    arrowDir: 'down',
  },
};

function minnowSvgGroup(accent: string, scale = 1): string {
  return `<g transform="scale(${scale})">
    <!-- リップ -->
    <path d="M 38 4 L 54 13 L 49 16 L 34 8 Z" fill="rgba(226,232,240,0.82)" stroke="#0A1730" stroke-width="1.5" />
    <!-- 尾びれ -->
    <path d="M -42 0 L -58 -11 L -52 0 L -58 11 Z" fill="${accent}" opacity="0.92" />
    <!-- ボディ -->
    <path d="M -44 0 C -34 -13, 10 -15, 42 -2 C 46 0, 46 2, 42 4 C 12 14, -32 12, -44 0 Z" fill="#F1F5F9" stroke="#0A1730" stroke-width="2.5" />
    <!-- 背中ライン -->
    <path d="M -38 -2 C -26 -11, 10 -12, 39 -2 C 12 -5, -24 -5, -38 -2 Z" fill="${accent}" opacity="0.88" />
    <!-- テールのシングルフック -->
    <path d="M -46 2 L -60 6 Q -66 14 -58 16" fill="none" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round" />
    <!-- 目 -->
    <circle cx="29" cy="-2" r="3.4" fill="#0A1730" />
    <circle cx="30" cy="-3" r="1.2" fill="#FFFFFF" />
  </g>`;
}

/** スプーン（右がラインアイ、左がフック。泳ぐ向きはミノーと同じく右） */
function spoonSvgGroup(accent: string, scale = 1): string {
  return `<g transform="scale(${scale})">
    <circle cx="44" cy="0" r="4" fill="none" stroke="#E2E8F0" stroke-width="2.2" />
    <path d="M 38 0 C 30 -12, 6 -20, -16 -18 C -40 -15, -40 15, -16 18 C 6 20, 30 12, 38 0 Z" fill="${accent}" stroke="#0A1730" stroke-width="2.5" />
    <ellipse cx="-8" cy="-6" rx="14" ry="6" fill="rgba(255,255,255,0.45)" />
    <circle cx="-42" cy="0" r="3.5" fill="none" stroke="#E2E8F0" stroke-width="2.2" />
    <path d="M -46 0 L -62 0 Q -70 10 -60 13" fill="none" stroke="#E2E8F0" stroke-width="2.4" stroke-linecap="round" />
  </g>`;
}

/** クランク（寸胴ボディ＋大きめのリップ） */
function crankSvgGroup(accent: string, scale = 1): string {
  return `<g transform="scale(${scale})">
    <path d="M 30 6 L 54 22 L 47 27 L 24 13 Z" fill="rgba(226,232,240,0.82)" stroke="#0A1730" stroke-width="1.5" />
    <path d="M -34 0 C -34 -20, 20 -24, 34 -4 C 38 2, 36 8, 30 12 C 12 22, -34 18, -34 0 Z" fill="#F1F5F9" stroke="#0A1730" stroke-width="2.5" />
    <path d="M -30 -4 C -26 -18, 16 -20, 32 -4 C 10 -9, -14 -9, -30 -4 Z" fill="${accent}" opacity="0.9" />
    <path d="M -36 2 L -48 6 Q -54 14 -46 16" fill="none" stroke="#CBD5E1" stroke-width="2" stroke-linecap="round" />
    <circle cx="18" cy="-4" r="4" fill="#0A1730" />
    <circle cx="19" cy="-5" r="1.4" fill="#FFFFFF" />
  </g>`;
}

/** メタルバイブ（体高のあるリップレス。背中にラインアイ） */
function vibrationSvgGroup(accent: string, scale = 1): string {
  return `<g transform="scale(${scale})">
    <circle cx="6" cy="-22" r="3.6" fill="none" stroke="#E2E8F0" stroke-width="2.2" />
    <path d="M 40 2 C 34 -14, 14 -20, -6 -18 L -40 -4 L -40 6 L -6 16 C 14 18, 34 14, 40 2 Z" fill="${accent}" stroke="#0A1730" stroke-width="2.5" />
    <path d="M -44 4 L -58 8 Q -64 16 -56 18" fill="none" stroke="#E2E8F0" stroke-width="2.2" stroke-linecap="round" />
    <circle cx="26" cy="-2" r="3.6" fill="#0A1730" />
    <circle cx="27" cy="-3" r="1.3" fill="#FFFFFF" />
  </g>`;
}

function lureSvgGroup(shape: CardShape | undefined, accent: string, scale = 1): string {
  switch (shape) {
    case 'spoon':
      return spoonSvgGroup(accent, scale);
    case 'crank':
      return crankSvgGroup(accent, scale);
    case 'vibration':
      return vibrationSvgGroup(accent, scale);
    default:
      return minnowSvgGroup(accent, scale);
  }
}

function vsDepthColumnHtml(opts: {
  side: 'left' | 'right';
  label: string;
  sub?: string;
  spec?: string;
  depth?: string;
  buoyancy: CardBuoyancy;
  shape?: CardShape;
  imageUri?: string;
  dimmed: boolean;
  emphasized: boolean;
}): string {
  const v = BUOYANCY_VISUAL[opts.buoyancy];
  const delay = opts.side === 'left' ? '0.08s' : '0.26s';
  const dy = v.targetY - v.startY;
  const arrowSvg =
    v.arrowDir === 'up'
      ? `<g transform="translate(316, 68)"><g class="depth-arrow">
          <line x1="0" y1="20" x2="0" y2="-4" stroke="${v.accent}" stroke-width="4" stroke-linecap="round" />
          <polyline points="-9,5 0,-6 9,5" fill="none" stroke="${v.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
        </g></g>`
      : v.arrowDir === 'flat'
        ? `<g transform="translate(316, 92)"><g class="depth-arrow">
            <line x1="-14" y1="0" x2="14" y2="0" stroke="${v.accent}" stroke-width="4" stroke-linecap="round" />
            <polyline points="6,-8 15,0 6,8" fill="none" stroke="${v.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
          </g></g>`
        : `<g transform="translate(316, ${Math.min(144, v.targetY - 12)})"><g class="depth-arrow">
            <line x1="0" y1="-20" x2="0" y2="6" stroke="${v.accent}" stroke-width="4" stroke-linecap="round" />
            <polyline points="-9,-3 0,8 9,-3" fill="none" stroke="${v.accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
          </g></g>`;

  const thumbHtml = opts.imageUri
    ? `<div class="vs-thumb"><img src="${opts.imageUri}" alt="" /></div>`
    : '';
  const specHtml = opts.spec
    ? `<div class="vs-spec">${escapeHtml(opts.spec)}</div>`
    : '';
  const depthText = opts.depth ?? v.defaultDepth;

  return `<div class="vs-col ${opts.dimmed ? 'dimmed' : ''} ${opts.emphasized ? 'emphasized' : ''}" style="--accent: ${v.accent}; --bar-pct: ${v.meterPct}%; --delay: ${delay}; --start-y: ${v.startY}px; --dy: ${dy}px; --tilt: ${v.tiltDeg}deg;">
    ${thumbHtml}
    <div class="vs-head-row">
      <span class="vs-code">${v.shortCode}</span>
      <div class="vs-label">${escapeHtml(opts.label)}</div>
    </div>
    ${opts.sub ? `<div class="vs-sub">${escapeHtml(opts.sub)}</div>` : '<div class="vs-sub">&nbsp;</div>'}
    ${specHtml}
    <div class="vs-svg-wrap">
      <svg viewBox="0 0 380 206" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="waterGrad-${opts.side}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(56, 189, 248, 0.28)" />
            <stop offset="55%" stop-color="rgba(29, 78, 137, 0.36)" />
            <stop offset="100%" stop-color="rgba(6, 14, 32, 0.85)" />
          </linearGradient>
        </defs>
        <!-- 水中断面背景 -->
        <rect x="14" y="34" width="352" height="148" rx="12" fill="url(#waterGrad-${opts.side})" />
        <!-- 水面の波 -->
        <path d="M 14 34 Q 58 28, 102 34 T 190 34 T 278 34 T 366 34" fill="none" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round" />
        <text x="26" y="24" fill="#7DD3FC" font-size="16" font-weight="700">水面</text>
        <!-- 水中のゆらぎ -->
        <line x1="36" y1="68" x2="112" y2="68" stroke="rgba(186,230,253,0.22)" stroke-width="2" stroke-dasharray="10 8" />
        <line x1="210" y1="104" x2="342" y2="104" stroke="rgba(186,230,253,0.18)" stroke-width="2" stroke-dasharray="10 8" />
        <line x1="48" y1="142" x2="156" y2="142" stroke="rgba(186,230,253,0.14)" stroke-width="2" stroke-dasharray="8 8" />
        <!-- 底 -->
        <path d="M 14 182 Q 52 168, 96 177 Q 148 164, 198 178 Q 254 166, 308 176 Q 340 170, 366 182 L 366 196 L 14 196 Z" fill="#1E2A3E" stroke="rgba(148,163,184,0.3)" stroke-width="2" />
        <text x="26" y="192" fill="#94A3B8" font-size="15" font-weight="700">底（ボトム）</text>
        <!-- 潜行・浮上軌道 -->
        <path class="swim-trail" d="${v.trailPath}" fill="none" stroke="${v.accent}" stroke-width="3" stroke-dasharray="8 7" opacity="0.85" />
        <!-- 方向矢印 -->
        ${arrowSvg}
        <!-- ルアー本体（CSS アニメーションで目標の泳層へ移動） -->
        <g class="lure-mover" transform="translate(192, ${v.startY})">
          <g class="lure-swim">
            ${lureSvgGroup(opts.shape, v.accent, 1.05)}
          </g>
        </g>
      </svg>
    </div>
    <div class="vs-meter">
      <div class="vs-meter-head">
        <span>${v.meterText}</span>
        <span class="vs-depth-val">${escapeHtml(depthText)}</span>
      </div>
      <div class="vs-meter-track">
        <div class="vs-meter-fill" style="background: linear-gradient(90deg, ${v.barStart}, ${v.accent});"></div>
      </div>
    </div>
  </div>`;
}

function vsDepthHtml(card: VsDepthCard, images?: { left?: string; right?: string }): string {
  const hl = card.highlight ?? 'both';
  const css = `
    .vs-grid {
      position: relative;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      align-items: stretch;
    }
    .vs-col {
      background: rgba(12, 26, 52, 0.78);
      border-radius: 26px;
      padding: 26px 22px 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      box-shadow: 0 20px 44px rgba(0, 0, 0, 0.36);
      animation: colIn 0.45s cubic-bezier(0.22, 1, 0.36, 1) var(--delay) both;
    }
    .vs-col.dimmed { opacity: 0.56; }
    .vs-col.emphasized {
      background: rgba(18, 40, 78, 0.90);
      box-shadow: 0 0 0 3px var(--accent), 0 24px 48px rgba(0, 0, 0, 0.46);
    }
    .vs-thumb {
      width: 184px;
      height: 102px;
      margin-bottom: 12px;
      border-radius: 16px;
      overflow: hidden;
      background: rgba(255, 255, 255, 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .vs-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .vs-head-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .vs-code {
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.10);
      color: var(--accent);
      font-size: 20px;
      font-weight: 900;
      letter-spacing: 0.04em;
    }
    .vs-label {
      font-size: 36px;
      font-weight: 900;
      color: #F4F7FD;
      letter-spacing: 0.02em;
      text-align: center;
      line-height: 1.15;
    }
    .vs-sub {
      margin-top: 6px;
      font-size: 22px;
      font-weight: 600;
      color: var(--accent);
      text-align: center;
      min-height: 28px;
    }
    .vs-spec {
      margin-top: 6px;
      padding: 4px 14px;
      border-radius: 999px;
      background: rgba(6, 13, 28, 0.65);
      color: #CBD5E1;
      font-size: 20px;
      font-weight: 700;
    }
    .vs-svg-wrap {
      width: 100%;
      height: 222px;
      margin-top: 12px;
    }
    .lure-swim {
      animation: lureDive 0.95s cubic-bezier(0.22, 1, 0.36, 1) calc(var(--delay) + 0.12s) both;
    }
    .swim-trail {
      animation: trailReveal 0.95s ease calc(var(--delay) + 0.14s) both;
    }
    .depth-arrow {
      animation: arrowReveal 0.85s ease calc(var(--delay) + 0.25s) both;
    }
    .vs-meter {
      width: 100%;
      margin-top: 10px;
    }
    .vs-meter-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      font-size: 20px;
      font-weight: 700;
      color: #E2E8F0;
      margin-bottom: 8px;
    }
    .vs-depth-val {
      color: var(--accent);
      font-weight: 800;
    }
    .vs-meter-track {
      width: 100%;
      height: 14px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.20);
      overflow: hidden;
    }
    .vs-meter-fill {
      width: var(--bar-pct);
      height: 100%;
      border-radius: 999px;
      transform-origin: left center;
      animation: fillBar 0.85s cubic-bezier(0.22, 1, 0.36, 1) calc(var(--delay) + 0.25s) both;
    }
    .vs-badge {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      width: 78px;
      height: 78px;
      border-radius: 999px;
      background: #0A1730;
      box-shadow: 0 0 0 4px rgba(247, 103, 7, 0.7), 0 12px 28px rgba(0,0,0,0.6);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      font-weight: 900;
      color: #FFA94D;
      letter-spacing: 0.04em;
      z-index: 2;
    }
    @keyframes colIn {
      from { opacity: 0; transform: translateY(18px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes lureDive {
      0% { transform: translate(-44px, 0px) rotate(0deg); opacity: 0.3; }
      30% { transform: translate(-16px, calc(var(--dy) * 0.4)) rotate(var(--tilt)); opacity: 1; }
      100% { transform: translate(0px, var(--dy)) rotate(0deg); opacity: 1; }
    }
    @keyframes trailReveal {
      from { opacity: 0; }
      to { opacity: 0.85; }
    }
    @keyframes arrowReveal {
      from { opacity: 0; transform: scale(0.8); }
      to { opacity: 0.95; transform: scale(1); }
    }
    @keyframes fillBar {
      from { transform: scaleX(0); }
      to { transform: scaleX(1); }
    }
  `;

  const hasBothImages = Boolean(images?.left && images?.right);
  const body = `
    <div class="card-head">
      <div class="card-title">${escapeHtml(card.title ?? `${card.leftLabel} vs ${card.rightLabel}`)}</div>
      <div class="card-badge subtle">泳層イメージ</div>
    </div>
    <div class="vs-grid">
      ${vsDepthColumnHtml({
        side: 'left',
        label: card.leftLabel,
        sub: card.leftSub,
        spec: card.leftSpec,
        depth: card.leftDepth,
        buoyancy: card.leftBuoyancy,
        shape: card.leftShape,
        imageUri: hasBothImages ? images?.left : undefined,
        dimmed: hl === 'right',
        emphasized: hl === 'left',
      })}
      <div class="vs-badge">VS</div>
      ${vsDepthColumnHtml({
        side: 'right',
        label: card.rightLabel,
        sub: card.rightSub,
        spec: card.rightSpec,
        depth: card.rightDepth,
        buoyancy: card.rightBuoyancy,
        shape: card.rightShape,
        imageUri: hasBothImages ? images?.right : undefined,
        dimmed: hl === 'left',
        emphasized: hl === 'right',
      })}
    </div>
  `;
  return cardShell(body, css);
}

// ---------------------------------------------------------------------------
// 2. range-fit（ポンドの水深・魚の活性 × ルアーの泳層 実寸断面図）

const ACTIVITY_LABEL: Record<CardActivity, { label: string; color: string; fish: number }> = {
  high: { label: '活性: 放流直後・高活性', color: '#FFA94D', fish: 3 },
  normal: { label: '活性: 通常', color: '#7DD3FC', fish: 2 },
  low: { label: '活性: スレ・低活性', color: '#C4B5FD', fish: 1 },
};

const BUOYANCY_CODE: Record<CardBuoyancy, string> = {
  floating: 'F',
  suspending: 'SP',
  'slow-sinking': 'SS',
  sinking: 'S',
  'heavy-sinking': 'HS',
};

/** 魚のシルエット（左向き） */
function fishSvg(x: number, y: number, color: string, scale = 1): string {
  return `<g transform="translate(${x}, ${y}) scale(${scale})" opacity="0.55">
    <path d="M -26 0 C -16 -10, 12 -10, 22 0 C 12 10, -16 10, -26 0 Z" fill="${color}" />
    <path d="M 20 0 L 32 -8 L 30 0 L 32 8 Z" fill="${color}" />
  </g>`;
}

function rangeFitHtml(card: RangeFitCard): string {
  const act = ACTIVITY_LABEL[card.activity];
  const maxScaleCm = Math.max(card.waterDepthCm + 20, card.depthMaxCm + 15, 80);

  // SVG 座標（900×416）
  const pondLeft = 150;
  const pondW = 704;
  const surfaceY = 74;
  const maxPondH = 290;
  const pxPerCm = maxPondH / maxScaleCm;

  const bedY = surfaceY + card.waterDepthCm * pxPerCm;
  const zoneTopY = surfaceY + card.depthMinCm * pxPerCm;
  const zoneBotY = surfaceY + card.depthMaxCm * pxPerCm;
  const zoneH = Math.max(24, zoneBotY - zoneTopY);

  const hitsBottom = card.depthMaxCm > card.waterDepthCm;
  // 高活性の魚は上ずりやすく、低活性の魚は沈みやすいという一般的な目安で、泳層と魚の層のずれを注意する
  const fishTopCm = card.activity === 'high' ? 0 : card.activity === 'low' ? card.waterDepthCm * 0.55 : card.waterDepthCm * 0.25;
  const fishBotCm = card.activity === 'high' ? card.waterDepthCm * 0.45 : card.activity === 'low' ? card.waterDepthCm : card.waterDepthCm * 0.75;
  const overlap = Math.min(card.depthMaxCm, fishBotCm) - Math.max(card.depthMinCm, fishTopCm);
  const missesFish = !hitsBottom && overlap <= 0;

  // メタルバイブ・ボトム系は底に届くこと自体が狙い（リフト&フォール・ボトムバンプ）
  const bottomLure = card.shape === 'vibration';
  const statusTone = hitsBottom ? (bottomLure ? 'ok' : 'danger') : missesFish ? 'warn' : 'ok';
  const statusText = hitsBottom && bottomLure
    ? 'ボトムを取れる（リフト&フォール・ボトムバンプ向き）'
    : hitsBottom
    ? `ボトム接触（泳層が水深を ${card.depthMaxCm - card.waterDepthCm}cm 超過・根掛かりとスレに注意）`
    : missesFish
      ? card.depthMaxCm < fishTopCm
        ? '魚より上を通過（ウエイトを上げる・カウントを長く）'
        : '魚より下を通過（ウエイトを下げる・巻きを速く）'
      : `泳層が合っている（水深 ${card.waterDepthCm}cm・底まで ${card.waterDepthCm - card.depthMaxCm}cm）`;

  const zoneColor = statusTone === 'danger' ? '#F43F5E' : statusTone === 'warn' ? '#F59E0B' : '#38BDF8';
  const zoneFill =
    statusTone === 'danger'
      ? 'rgba(244, 63, 94, 0.25)'
      : statusTone === 'warn'
        ? 'rgba(245, 158, 11, 0.24)'
        : 'rgba(56, 189, 248, 0.24)';

  const fishY0 = surfaceY + fishTopCm * pxPerCm;
  const fishY1 = surfaceY + Math.min(fishBotCm, card.waterDepthCm) * pxPerCm;
  const fishes = Array.from({ length: act.fish + 1 }, (_, idx) => {
    const fy = fishY0 + ((fishY1 - fishY0) * (idx + 0.5)) / (act.fish + 1);
    const fx = pondLeft + 50 + idx * 30;
    return fishSvg(fx, Math.min(bedY - 14, Math.max(surfaceY + 16, fy)), act.color, 0.9);
  }).join('');

  const zoneLeft = pondLeft + 150;
  const zoneW = pondW - 166;
  const lureY = Math.min(bedY - 22, Math.max(surfaceY + 26, (zoneTopY + Math.min(zoneBotY, bedY)) / 2));
  const lureX = zoneLeft + 62;
  const labelAbove = zoneTopY >= surfaceY + 62;
  const labelTopY = labelAbove ? zoneTopY - 40 : Math.max(surfaceY + 26, Math.min(zoneTopY + 28, bedY - 40));
  const specText = [
    card.lengthMm ? `${card.lengthMm}mm` : '',
    `${card.weightG}g`,
  ]
    .filter(Boolean)
    .join(' / ');

  const css = `
    .range-panel {
      background: rgba(12, 26, 52, 0.78);
      border-radius: 28px;
      padding: 24px 26px 22px;
      box-shadow: 0 20px 44px rgba(0, 0, 0, 0.36);
    }
    .range-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
      padding: 0 6px;
    }
    .range-name {
      font-size: 26px;
      font-weight: 800;
      color: #E2E8F0;
    }
    .activity-pill {
      padding: 6px 16px;
      border-radius: 999px;
      background: rgba(6, 13, 28, 0.75);
      color: ${act.color};
      font-size: 21px;
      font-weight: 800;
    }
    .range-svg {
      width: 100%;
      height: 416px;
      display: block;
    }
    .range-footer {
      margin-top: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      align-items: center;
    }
    .status-pill {
      display: inline-block;
      padding: 10px 24px;
      border-radius: 999px;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .status-pill.danger { background: rgba(244, 63, 94, 0.24); color: #FDA4AF; }
    .status-pill.warn { background: rgba(245, 158, 11, 0.24); color: #FDE68A; }
    .status-pill.ok { background: rgba(56, 189, 248, 0.22); color: #BAE6FD; }
    .range-note {
      font-size: 23px;
      font-weight: 600;
      color: #CBD5E1;
      text-align: center;
    }
  `;

  const body = `
    <div class="card-head">
      <div class="card-title">${escapeHtml(card.title ?? `${card.fieldLabel} × ${card.lureLabel}`)}</div>
      <div class="card-badge">泳層適合図</div>
    </div>
    <div class="range-panel">
      <div class="range-meta">
        <div class="range-name">${escapeHtml(card.fieldLabel)}（水深 ${card.waterDepthCm}cm）</div>
        <div class="activity-pill">${act.label}</div>
      </div>
      <svg class="range-svg" viewBox="0 0 900 416" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="pondWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="rgba(56, 189, 248, 0.30)" />
            <stop offset="65%" stop-color="rgba(29, 78, 137, 0.46)" />
            <stop offset="100%" stop-color="rgba(8, 18, 40, 0.86)" />
          </linearGradient>
          <pattern id="snagHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(244,63,94,0.52)" stroke-width="5" />
          </pattern>
        </defs>

        <!-- 左側の水深目盛り -->
        <line x1="${pondLeft - 24}" y1="${surfaceY}" x2="${pondLeft - 24}" y2="${bedY}" stroke="#94A3B8" stroke-width="2.5" />
        <line x1="${pondLeft - 34}" y1="${surfaceY}" x2="${pondLeft - 14}" y2="${surfaceY}" stroke="#94A3B8" stroke-width="2.5" />
        <line x1="${pondLeft - 34}" y1="${bedY}" x2="${pondLeft - 14}" y2="${bedY}" stroke="#94A3B8" stroke-width="2.5" />
        <text x="${pondLeft - 42}" y="${surfaceY + 6}" text-anchor="end" fill="#7DD3FC" font-size="20" font-weight="700">0cm</text>
        <text x="${pondLeft - 42}" y="${bedY + 6}" text-anchor="end" fill="#E2E8F0" font-size="21" font-weight="800">${card.waterDepthCm}cm</text>

        <!-- 水柱 -->
        <rect x="${pondLeft}" y="${surfaceY}" width="${pondW}" height="${Math.max(20, bedY - surfaceY)}" fill="url(#pondWater)" />
        <!-- 水面（ポンドなので波は穏やか） -->
        <line x1="${pondLeft}" y1="${surfaceY}" x2="${pondLeft + pondW}" y2="${surfaceY}" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" />
        <ellipse cx="${pondLeft + pondW - 120}" cy="${surfaceY}" rx="46" ry="6" fill="none" stroke="rgba(186,230,253,0.5)" stroke-width="2" />
        <ellipse cx="${pondLeft + pondW - 120}" cy="${surfaceY}" rx="76" ry="10" fill="none" stroke="rgba(186,230,253,0.28)" stroke-width="2" />
        <text x="${pondLeft + 16}" y="${surfaceY - 14}" fill="#7DD3FC" font-size="21" font-weight="700">水面</text>

        <!-- 魚がいる層（活性の目安） -->
        ${fishes}

        <!-- ルアーの泳層帯 -->
        <rect x="${zoneLeft}" y="${zoneTopY}" width="${zoneW}" height="${zoneH}" rx="12" fill="${zoneFill}" stroke="${zoneColor}" stroke-width="3.5" />

        <!-- 底 -->
        <path d="M ${pondLeft} ${bedY} L ${pondLeft + pondW} ${bedY} L ${pondLeft + pondW} 396 L ${pondLeft} 396 Z" fill="#1B2638" stroke="#4B5D7A" stroke-width="3" />
        <text x="${pondLeft + 16}" y="${Math.min(388, bedY + 36)}" fill="#94A3B8" font-size="20" font-weight="700">底（ボトム）</text>

        ${
          hitsBottom
            ? `<rect x="${zoneLeft}" y="${bedY}" width="${zoneW}" height="${Math.min(386 - bedY, Math.max(24, zoneBotY - bedY))}" rx="8" fill="${bottomLure ? 'rgba(56, 189, 248, 0.16)' : 'url(#snagHatch)'}" stroke="${bottomLure ? '#38BDF8' : '#FB7185'}" stroke-width="2.5" stroke-dasharray="8 6" />
               <text x="${zoneLeft + zoneW - 18}" y="${Math.min(380, bedY + Math.min(386 - bedY, Math.max(24, zoneBotY - bedY)) / 2 + 7)}" text-anchor="end" fill="${bottomLure ? '#BAE6FD' : '#FDA4AF'}" font-size="19" font-weight="800">${bottomLure ? '▼ ボトムに届く' : '▲ 底に接触'}</text>`
            : ''
        }

        <!-- ルアーとラベル -->
        <g transform="translate(${lureX}, ${lureY})">
          ${lureSvgGroup(card.shape ?? 'spoon', zoneColor, 1.2)}
        </g>
        <text x="${zoneLeft + zoneW - 14}" y="${labelTopY}" text-anchor="end" fill="#F4F7FD" font-size="23" font-weight="800">${escapeHtml(card.lureLabel)}</text>
        <text x="${zoneLeft + zoneW - 14}" y="${labelTopY + 27}" text-anchor="end" fill="${zoneColor}" font-size="20" font-weight="800">${specText} (${BUOYANCY_CODE[card.buoyancy]})・泳層 ${card.depthMinCm}〜${card.depthMaxCm}cm</text>
      </svg>
      <div class="range-footer">
        <div class="status-pill ${statusTone}">${escapeHtml(statusText)}</div>
        ${card.note ? `<div class="range-note">${escapeHtml(card.note)}</div>` : ''}
      </div>
    </div>
  `;
  return cardShell(body, css);
}

// ---------------------------------------------------------------------------
// 3. data-stat（実測集計データのアニメーション棒グラフ）

function dataStatHtml(card: DataStatCard): string {
  const maxVal = Math.max(1, ...card.bars.map((b) => b.value));
  const css = `
    .stat-panel {
      background: rgba(12, 26, 52, 0.78);
      border-radius: 28px;
      padding: 34px 36px 30px;
      box-shadow: 0 20px 44px rgba(0, 0, 0, 0.36);
      display: flex;
      flex-direction: column;
      gap: 28px;
    }
    .stat-hero {
      text-align: center;
      padding-bottom: 18px;
      border-bottom: 1px solid rgba(191, 219, 254, 0.18);
      animation: heroPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.05s both;
    }
    .stat-big {
      font-size: 88px;
      font-weight: 900;
      line-height: 1.08;
      letter-spacing: -0.01em;
      background: linear-gradient(135deg, #F4F7FD 15%, #7DD3FC 60%, #FFA94D 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .stat-big-label {
      margin-top: 10px;
      font-size: 28px;
      font-weight: 700;
      color: #CBD5E1;
    }
    .stat-bars {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }
    .bar-row {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .bar-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .bar-label {
      font-size: 26px;
      font-weight: 700;
      color: #E2E8F0;
    }
    .bar-val {
      font-size: 26px;
      font-weight: 800;
      color: #94A3B8;
    }
    .bar-row.accent .bar-label { color: #F4F7FD; }
    .bar-row.accent .bar-val { color: #FBBF24; }
    .bar-track {
      width: 100%;
      height: 22px;
      border-radius: 999px;
      background: rgba(148, 163, 184, 0.16);
      overflow: hidden;
    }
    .bar-fill {
      width: var(--w);
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #1E5449, #2D7D6D);
      transform-origin: left center;
      animation: barGrow 0.8s cubic-bezier(0.22, 1, 0.36, 1) var(--delay) both;
    }
    .bar-row.accent .bar-fill {
      background: linear-gradient(90deg, #D97706, #FBBF24);
      box-shadow: 0 0 18px rgba(245, 158, 11, 0.45);
    }
    .stat-foot {
      text-align: right;
      font-size: 20px;
      font-weight: 600;
      color: #7C9A92;
    }
    @keyframes heroPop {
      from { opacity: 0; transform: scale(0.92) translateY(10px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes barGrow {
      from { transform: scaleX(0); }
      to { transform: scaleX(1); }
    }
  `;

  const barsHtml = card.bars
    .map((b, idx) => {
      const pct = Math.max(4, Math.min(100, (b.value / maxVal) * 100));
      const delay = (0.18 + idx * 0.12).toFixed(2);
      return `<div class="bar-row ${b.accent ? 'accent' : ''}" style="--w: ${pct.toFixed(1)}%; --delay: ${delay}s;">
        <div class="bar-head">
          <span class="bar-label">${escapeHtml(b.label)}</span>
          <span class="bar-val">${escapeHtml(b.display)}</span>
        </div>
        <div class="bar-track"><div class="bar-fill"></div></div>
      </div>`;
    })
    .join('');

  const body = `
    <div class="card-head">
      <div class="card-title">${escapeHtml(card.title)}</div>
      <div class="card-badge">実測データ</div>
    </div>
    <div class="stat-panel">
      <div class="stat-hero">
        <div class="stat-big">${escapeHtml(card.bigNumber)}</div>
        <div class="stat-big-label">${escapeHtml(card.bigLabel)}</div>
      </div>
      <div class="stat-bars">${barsHtml}</div>
      <div class="stat-foot">${escapeHtml(card.footnote ?? `${SITE.name} 掲載データ集計`)}</div>
    </div>
  `;
  return cardShell(body, css);
}

// ---------------------------------------------------------------------------
// 4. summary-table（保存用：条件別の早見表）

function summaryTableHtml(card: SummaryTableCard): string {
  const css = `
    .tbl-panel {
      background: rgba(12, 26, 52, 0.82);
      border-radius: 28px;
      padding: 26px 28px;
      box-shadow: 0 22px 48px rgba(0, 0, 0, 0.40);
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .tbl-row {
      display: grid;
      grid-template-columns: 1.05fr 1fr;
      gap: 18px;
      align-items: center;
      background: rgba(18, 49, 44, 0.68);
      border-radius: 20px;
      padding: 20px 24px;
    }
    .tbl-cond {
      font-size: 27px;
      font-weight: 700;
      color: #E2F1EC;
      line-height: 1.3;
    }
    .tbl-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      text-align: right;
      gap: 4px;
    }
    .tbl-pick {
      display: inline-block;
      padding: 8px 18px;
      border-radius: 12px;
      background: rgba(52, 211, 153, 0.20);
      color: #6EE7B7;
      font-size: 28px;
      font-weight: 900;
      line-height: 1.2;
    }
    .tbl-row:nth-child(2) .tbl-pick {
      background: rgba(245, 158, 11, 0.22);
      color: #FDE68A;
    }
    .tbl-row:nth-child(3) .tbl-pick {
      background: rgba(56, 189, 248, 0.20);
      color: #7DD3FC;
    }
    .tbl-row:nth-child(4) .tbl-pick {
      background: rgba(251, 113, 133, 0.20);
      color: #FDA4AF;
    }
    .tbl-note {
      font-size: 20px;
      font-weight: 600;
      color: #9BB5AD;
    }
    .search-bar {
      margin-top: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      padding: 16px 28px;
      border-radius: 999px;
      background: rgba(4, 15, 13, 0.90);
      box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.55);
      font-size: 27px;
      font-weight: 800;
      color: #F4F7FD;
      letter-spacing: 0.02em;
    }
    .search-icon {
      width: 26px;
      height: 26px;
      flex-shrink: 0;
    }
  `;

  const rowsHtml = card.rows
    .map(
      (r) => `<div class="tbl-row">
        <div class="tbl-cond">${escapeHtml(r.condition)}</div>
        <div class="tbl-right">
          <div class="tbl-pick">${escapeHtml(r.pick)}</div>
          ${r.note ? `<div class="tbl-note">${escapeHtml(r.note)}</div>` : ''}
        </div>
      </div>`
    )
    .join('');

  const searchSvg = `<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="#FBBF24" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>`;
  const searchHtml = card.searchHint
    ? `<div class="search-bar">${searchSvg}<span>${escapeHtml(card.searchHint)}</span></div>`
    : '';

  const body = `
    <div class="card-head">
      <div class="card-title">${escapeHtml(card.title)}</div>
      <div class="card-badge amber">保存用</div>
    </div>
    <div class="tbl-panel">
      ${rowsHtml}
      ${searchHtml}
    </div>
  `;
  return cardShell(body, css);
}

// ---------------------------------------------------------------------------
// レンダラー（静止 PNG / コマ送り MJPEG パイプ）

const isAnimatedTemplate = (template: CardSpec['template']) => template === 'vs-depth' || template === 'data-stat';

export async function buildCardHtml(card: CardSpec, images?: { left?: string; right?: string }): Promise<string> {
  if (card.template === 'vs-depth') {
    const [left, right] = await Promise.all([toDataUri(images?.left), toDataUri(images?.right)]);
    return vsDepthHtml(card, { left, right });
  }
  if (card.template === 'range-fit') return rangeFitHtml(card);
  if (card.template === 'data-stat') return dataStatHtml(card);
  return summaryTableHtml(card);
}

async function renderStaticCard(page: Page, html: string, dur: number, out: string): Promise<void> {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const png = path.join(PARTS_DIR, `card-${path.basename(out, path.extname(out))}.png`);
  await page.screenshot({ path: png });
  const d = dur.toFixed(3);
  const frames = String(Math.ceil(dur * FPS));
  await ffmpeg(['-loop', '1', '-framerate', String(FPS), '-t', d, '-i', png, '-frames:v', frames, ...ENCODE_ARGS, out]);
}

async function renderAnimatedCard(page: Page, html: string, dur: number, out: string): Promise<void> {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = 0;
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });

  const animSec = Math.min(dur, ANIM_DURATION_SEC);
  const animFrames = Math.max(2, Math.ceil(animSec * FPS));
  const holdSec = Math.max(0, dur - animFrames / FPS) + 0.1;
  const totalFrames = String(Math.ceil(dur * FPS));
  const vf = `tpad=stop_mode=clone:stop_duration=${holdSec.toFixed(3)},setsar=1`;

  const proc = spawn(
    'ffmpeg',
    [
      '-y',
      '-loglevel', 'error',
      '-f', 'image2pipe',
      '-framerate', String(FPS),
      '-c:v', 'mjpeg',
      '-i', '-',
      '-vf', vf,
      '-frames:v', totalFrames,
      ...ENCODE_ARGS,
      out,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );

  let stderr = '';
  proc.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString('utf8');
  });

  const exited = new Promise<void>((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg (card anim) failed (${code}): ${stderr.slice(-600)}`));
    });
  });

  try {
    for (let f = 0; f < animFrames; f++) {
      const ms = (f / FPS) * 1000;
      await page.evaluate((t) => {
        for (const a of document.getAnimations()) {
          a.pause();
          a.currentTime = t;
        }
      }, ms);
      const buf = await page.screenshot({ type: 'jpeg', quality: 90 });
      if (!proc.stdin.write(buf)) await once(proc.stdin, 'drain');
    }
    proc.stdin.end();
  } catch (e) {
    proc.kill('SIGKILL');
    throw e;
  }

  await exited;
}

export interface CardRenderer {
  render: (card: CardSpec, dur: number, out: string, images?: { left?: string; right?: string }) => Promise<void>;
  close: () => Promise<void>;
}

/** 1回の動画生成内で Chromium を再利用するためのカードレンダラー（実際に card ビートが来たときだけ起動） */
export function createCardRenderer(): CardRenderer {
  let browser: Browser | undefined;
  let page: Page | undefined;

  const ensurePage = async (): Promise<Page> => {
    if (page) return page;
    browser = await chromium.launch({ executablePath: chromePath() });
    page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    return page;
  };

  return {
    async render(card, dur, out, images) {
      const p = await ensurePage();
      const html = await buildCardHtml(card, images);
      if (isAnimatedTemplate(card.template)) {
        await renderAnimatedCard(p, html, dur, out);
      } else {
        await renderStaticCard(p, html, dur, out);
      }
    },
    async close() {
      if (browser) {
        await browser.close();
        browser = undefined;
        page = undefined;
      }
    },
  };
}
