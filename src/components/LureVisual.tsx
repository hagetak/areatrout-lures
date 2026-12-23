'use client';

import React, { useId, useState } from 'react';
import { Box, CardMedia, Link, Typography } from '@mui/material';
import type { BodyMaterial, BuoyancyType, LureCategory } from '../../lib/types';
import type { LureListItem } from '../../lib/listData';
import {
  getVariationBuoyancy,
  mapBodyMaterialToShort,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
} from '../../lib/utils';

interface LureVisualProps {
  lure: LureListItem;
  variant: 'detail' | 'card';
}

function getBuoyancyColors(buoyancy: BuoyancyType): {
  stroke: string;
  bodyStart: string;
  bodyEnd: string;
  badgeBg: string;
  badgeText: string;
} {
  switch (buoyancy) {
    case 'heavy-sinking':
      return {
        stroke: '#FB923C',
        bodyStart: 'rgba(251, 146, 60, 0.34)',
        bodyEnd: 'rgba(20, 184, 166, 0.14)',
        badgeBg: 'rgba(251, 146, 60, 0.24)',
        badgeText: '#FDBA74',
      };
    case 'sinking':
      return {
        stroke: '#38BDF8',
        bodyStart: 'rgba(56, 189, 248, 0.34)',
        bodyEnd: 'rgba(16, 185, 129, 0.14)',
        badgeBg: 'rgba(56, 189, 248, 0.22)',
        badgeText: '#7DD3FC',
      };
    case 'floating':
      return {
        stroke: '#34D399',
        bodyStart: 'rgba(52, 211, 153, 0.34)',
        bodyEnd: 'rgba(56, 189, 248, 0.12)',
        badgeBg: 'rgba(52, 211, 153, 0.22)',
        badgeText: '#6EE7B7',
      };
    case 'slow-sinking':
      return {
        stroke: '#2DD4BF',
        bodyStart: 'rgba(45, 212, 191, 0.32)',
        bodyEnd: 'rgba(56, 189, 248, 0.12)',
        badgeBg: 'rgba(45, 212, 191, 0.22)',
        badgeText: '#99F6E4',
      };
    case 'suspending':
      return {
        stroke: '#C084FC',
        bodyStart: 'rgba(192, 132, 252, 0.32)',
        bodyEnd: 'rgba(56, 189, 248, 0.12)',
        badgeBg: 'rgba(192, 132, 252, 0.22)',
        badgeText: '#E9D5FF',
      };
    default:
      return {
        stroke: '#38BDF8',
        bodyStart: 'rgba(56, 189, 248, 0.28)',
        bodyEnd: 'rgba(56, 189, 248, 0.1)',
        badgeBg: 'rgba(56, 189, 248, 0.2)',
        badgeText: '#7DD3FC',
      };
  }
}

function getMaterialBadgeColors(material: BodyMaterial): {
  bg: string;
  text: string;
} {
  switch (material) {
    case 'balsa':
    case 'wood':
      return { bg: 'rgba(245, 158, 11, 0.22)', text: '#FDE68A' };
    case 'resin':
      return { bg: 'rgba(167, 139, 250, 0.22)', text: '#DDD6FE' };
    case 'metal':
      return { bg: 'rgba(203, 213, 225, 0.22)', text: '#F1F5F9' };
    default:
      return { bg: 'rgba(255, 255, 255, 0.13)', text: '#E2E8F5' };
  }
}

function estimateBadgeWidth(label: string, fontSize: number, padX: number): number {
  let units = 0;
  for (const ch of label) {
    units += ch.charCodeAt(0) > 0x7f ? 1.05 : 0.62;
  }
  return Math.ceil(units * fontSize + padX * 2);
}

/**
 * ミノーのシルエット SVG パス（左が頭・右がテール）
 */
function MinnowSilhouette({
  startX,
  centerY,
  bodyLength,
  bodyHeight,
  hasLip,
  gradId,
  strokeColor,
}: {
  startX: number;
  centerY: number;
  bodyLength: number;
  bodyHeight: number;
  hasLip: boolean;
  gradId: string;
  strokeColor: string;
}) {
  const x0 = startX; // ノーズ先端
  const xEnd = startX + bodyLength; // テール先端
  const halfH = bodyHeight / 2;

  // ミノーらしい流線型ボディ
  const bodyPath = [
    `M ${x0} ${centerY + halfH * 0.08}`,
    `C ${x0 + bodyLength * 0.12} ${centerY - halfH * 0.85}, ${x0 + bodyLength * 0.42} ${centerY - halfH * 1.05}, ${x0 + bodyLength * 0.68} ${centerY - halfH * 0.68}`,
    `C ${x0 + bodyLength * 0.84} ${centerY - halfH * 0.44}, ${x0 + bodyLength * 0.94} ${centerY - halfH * 0.28}, ${xEnd} ${centerY - halfH * 0.22}`,
    `L ${xEnd} ${centerY + halfH * 0.22}`,
    `C ${x0 + bodyLength * 0.94} ${centerY + halfH * 0.28}, ${x0 + bodyLength * 0.82} ${centerY + halfH * 0.48}, ${x0 + bodyLength * 0.64} ${centerY + halfH * 0.78}`,
    `C ${x0 + bodyLength * 0.38} ${centerY + halfH * 1.08}, ${x0 + bodyLength * 0.14} ${centerY + halfH * 0.82}, ${x0} ${centerY + halfH * 0.08}`,
    'Z',
  ].join(' ');

  // リップ（ノーズ下から前方斜め下へ）
  const lipLen = Math.max(10, bodyLength * 0.16);
  const lipDrop = Math.max(7, bodyHeight * 0.48);
  const lipPath = [
    `M ${x0 + bodyLength * 0.03} ${centerY + halfH * 0.28}`,
    `L ${x0 - lipLen} ${centerY + halfH * 0.28 + lipDrop}`,
    `Q ${x0 - lipLen * 0.65} ${centerY + halfH * 0.28 + lipDrop + 4}, ${x0 + bodyLength * 0.11} ${centerY + halfH * 0.68}`,
    'Z',
  ].join(' ');

  const eyeX = x0 + bodyLength * 0.135;
  const eyeY = centerY - halfH * 0.12;
  const eyeR = Math.max(3, bodyHeight * 0.13);


  return (
    <g>
      {/* リップ */}
      {hasLip && (
        <path
          d={lipPath}
          fill="rgba(224, 242, 254, 0.22)"
          stroke="rgba(186, 230, 253, 0.7)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}

      {/* ラインアイ（ノーズ先端） */}
      <circle
        cx={x0 - 3}
        cy={centerY + halfH * 0.06}
        r={Math.max(2, bodyHeight * 0.08)}
        fill="none"
        stroke="rgba(226, 232, 240, 0.75)"
        strokeWidth="1.2"
      />

      {/* ベリーフックアイ & テールフックアイ */}
      <circle
        cx={x0 + bodyLength * 0.44}
        cy={centerY + halfH * 0.96}
        r={Math.max(2, bodyHeight * 0.08)}
        fill="none"
        stroke="rgba(226, 232, 240, 0.65)"
        strokeWidth="1.2"
      />
      <circle
        cx={xEnd + 3}
        cy={centerY}
        r={Math.max(2, bodyHeight * 0.08)}
        fill="none"
        stroke="rgba(226, 232, 240, 0.65)"
        strokeWidth="1.2"
      />

      {/* ミノー本体 */}
      <path
        d={bodyPath}
        fill={`url(#${gradId})`}
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />

      {/* 側線（ラテラルライン） */}
      <path
        d={`M ${x0 + bodyLength * 0.24} ${centerY - halfH * 0.05} Q ${x0 + bodyLength * 0.56} ${centerY - halfH * 0.16} ${x0 + bodyLength * 0.92} ${centerY - halfH * 0.03}`}
        fill="none"
        stroke="rgba(255, 255, 255, 0.28)"
        strokeWidth="1"
        strokeDasharray="3 2"
      />


      {/* エラ線 */}
      <path
        d={`M ${x0 + bodyLength * 0.22} ${centerY - halfH * 0.52} Q ${x0 + bodyLength * 0.26} ${centerY} ${x0 + bodyLength * 0.2} ${centerY + halfH * 0.56}`}
        fill="none"
        stroke="rgba(255, 255, 255, 0.35)"
        strokeWidth="1.1"
      />

      {/* 目 */}
      <circle cx={eyeX} cy={eyeY} r={eyeR} fill="#F8FAFC" opacity="0.92" />
      <circle cx={eyeX - eyeR * 0.12} cy={eyeY} r={eyeR * 0.52} fill="#0F172A" />
    </g>
  );
}


interface SilhouetteProps {
  startX: number;
  centerY: number;
  bodyLength: number;
  bodyHeight: number;
  hasLip: boolean;
  gradId: string;
  strokeColor: string;
}

const EYELET_STROKE = 'rgba(226, 232, 240, 0.7)';

/** スプーン（左がラインアイ側・右がフック側のティアドロップ形状） */
function SpoonSilhouette({ startX, centerY, bodyLength, bodyHeight, gradId, strokeColor }: SilhouetteProps) {
  const x0 = startX;
  const xEnd = startX + bodyLength;
  const halfH = bodyHeight * 0.62;
  const bodyPath = [
    `M ${x0} ${centerY}`,
    `C ${x0 + bodyLength * 0.18} ${centerY - halfH * 0.55}, ${x0 + bodyLength * 0.5} ${centerY - halfH * 1.05}, ${x0 + bodyLength * 0.78} ${centerY - halfH * 0.95}`,
    `C ${xEnd + bodyLength * 0.02} ${centerY - halfH * 0.75}, ${xEnd + bodyLength * 0.02} ${centerY + halfH * 0.75}, ${x0 + bodyLength * 0.78} ${centerY + halfH * 0.95}`,
    `C ${x0 + bodyLength * 0.5} ${centerY + halfH * 1.05}, ${x0 + bodyLength * 0.18} ${centerY + halfH * 0.55}, ${x0} ${centerY}`,
    'Z',
  ].join(' ');
  const r = Math.max(2, bodyHeight * 0.08);
  const hookX = xEnd + r * 2.2;
  return (
    <g>
      <circle cx={x0 - r * 1.6} cy={centerY} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <path d={bodyPath} fill={`url(#${gradId})`} stroke={strokeColor} strokeWidth="1.75" strokeLinejoin="round" />
      {/* カップの反射 */}
      <ellipse
        cx={x0 + bodyLength * 0.58}
        cy={centerY - halfH * 0.2}
        rx={bodyLength * 0.2}
        ry={halfH * 0.35}
        fill="rgba(255, 255, 255, 0.16)"
      />
      {/* シングルフック */}
      <circle cx={hookX} cy={centerY} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <path
        d={`M ${hookX + r} ${centerY} L ${hookX + r * 6} ${centerY} Q ${hookX + r * 8} ${centerY + r * 4} ${hookX + r * 5} ${centerY + r * 4.5}`}
        fill="none"
        stroke={EYELET_STROKE}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </g>
  );
}

/** クランク・ボトムプラグ（寸胴ボディ＋リップ） */
function CrankSilhouette({ startX, centerY, bodyLength, bodyHeight, hasLip, gradId, strokeColor }: SilhouetteProps) {
  const x0 = startX;
  const xEnd = startX + bodyLength;
  const halfH = bodyHeight * 0.85;
  const bodyPath = [
    `M ${x0} ${centerY}`,
    `C ${x0} ${centerY - halfH * 0.95}, ${x0 + bodyLength * 0.55} ${centerY - halfH * 1.15}, ${x0 + bodyLength * 0.82} ${centerY - halfH * 0.6}`,
    `C ${xEnd} ${centerY - halfH * 0.3}, ${xEnd} ${centerY + halfH * 0.3}, ${x0 + bodyLength * 0.82} ${centerY + halfH * 0.6}`,
    `C ${x0 + bodyLength * 0.55} ${centerY + halfH * 1.15}, ${x0} ${centerY + halfH * 0.95}, ${x0} ${centerY}`,
    'Z',
  ].join(' ');
  const lipLen = Math.max(10, bodyLength * 0.34);
  const lipPath = [
    `M ${x0 + bodyLength * 0.04} ${centerY + halfH * 0.35}`,
    `L ${x0 - lipLen * 0.8} ${centerY + halfH * 0.35 + lipLen * 0.7}`,
    `Q ${x0 - lipLen * 0.5} ${centerY + halfH * 0.35 + lipLen * 0.95}, ${x0 + bodyLength * 0.14} ${centerY + halfH * 0.75}`,
    'Z',
  ].join(' ');
  const eyeX = x0 + bodyLength * 0.2;
  const eyeY = centerY - halfH * 0.25;
  const eyeR = Math.max(3, bodyHeight * 0.14);
  const r = Math.max(2, bodyHeight * 0.08);
  return (
    <g>
      {hasLip && (
        <path d={lipPath} fill="rgba(224, 242, 254, 0.22)" stroke="rgba(186, 230, 253, 0.7)" strokeWidth="1.2" strokeLinejoin="round" />
      )}
      <circle cx={x0 + bodyLength * 0.45} cy={centerY + halfH * 1.02} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <circle cx={xEnd + r} cy={centerY} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <path d={bodyPath} fill={`url(#${gradId})`} stroke={strokeColor} strokeWidth="1.75" strokeLinejoin="round" />
      <circle cx={eyeX} cy={eyeY} r={eyeR} fill="#F8FAFC" opacity="0.92" />
      <circle cx={eyeX - eyeR * 0.12} cy={eyeY} r={eyeR * 0.52} fill="#0F172A" />
    </g>
  );
}

/** バイブレーション（体高のあるリップレスボディ・背中にラインアイ） */
function VibrationSilhouette({ startX, centerY, bodyLength, bodyHeight, gradId, strokeColor }: SilhouetteProps) {
  const x0 = startX;
  const xEnd = startX + bodyLength;
  const halfH = bodyHeight * 0.95;
  const bodyPath = [
    `M ${x0} ${centerY + halfH * 0.1}`,
    `C ${x0 + bodyLength * 0.1} ${centerY - halfH * 0.9}, ${x0 + bodyLength * 0.45} ${centerY - halfH * 1.05}, ${x0 + bodyLength * 0.7} ${centerY - halfH * 0.55}`,
    `L ${xEnd} ${centerY - halfH * 0.05}`,
    `L ${x0 + bodyLength * 0.7} ${centerY + halfH * 0.6}`,
    `C ${x0 + bodyLength * 0.45} ${centerY + halfH * 0.95}, ${x0 + bodyLength * 0.1} ${centerY + halfH * 0.8}, ${x0} ${centerY + halfH * 0.1}`,
    'Z',
  ].join(' ');
  const r = Math.max(2, bodyHeight * 0.08);
  const eyeX = x0 + bodyLength * 0.16;
  const eyeY = centerY - halfH * 0.15;
  const eyeR = Math.max(3, bodyHeight * 0.13);
  return (
    <g>
      <circle cx={x0 + bodyLength * 0.32} cy={centerY - halfH * 1.05} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <circle cx={x0 + bodyLength * 0.35} cy={centerY + halfH * 0.98} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <circle cx={xEnd - r} cy={centerY + halfH * 0.35} r={r} fill="none" stroke={EYELET_STROKE} strokeWidth="1.2" />
      <path d={bodyPath} fill={`url(#${gradId})`} stroke={strokeColor} strokeWidth="1.75" strokeLinejoin="round" />
      <circle cx={eyeX} cy={eyeY} r={eyeR} fill="#F8FAFC" opacity="0.92" />
      <circle cx={eyeX - eyeR * 0.12} cy={eyeY} r={eyeR * 0.52} fill="#0F172A" />
    </g>
  );
}

function LureSilhouette({ category, ...props }: SilhouetteProps & { category: LureCategory }) {
  switch (category) {
    case 'spoon':
      return <SpoonSilhouette {...props} />;
    case 'crank':
    case 'bottom':
      return <CrankSilhouette {...props} />;
    case 'vibration':
      return <VibrationSilhouette {...props} />;
    default:
      return <MinnowSilhouette {...props} />;
  }
}

/** 図解の表示長さ（px 比率）に使う全長。スプーンなど全長非公表のものは自重から見た目の目安だけを作る（数値としては表示しない） */
function visualLengthMm(lure: LureListItem, lengthMm: number | undefined, weightG: number | undefined): number {
  if (typeof lengthMm === 'number') return lengthMm;
  if (lure.category === 'spoon' && typeof weightG === 'number') return 18 + weightG * 5;
  return 40;
}

const LureSpecDiagram: React.FC<{ lure: LureListItem; variant: 'detail' | 'card' }> = React.memo(
  ({ lure, variant }) => {
    const uid = useId().replace(/:/g, '');
    const primaryVariation = lure.variations?.[0];
    const lengthMm = primaryVariation?.lengthMm;
    const categoryLabel = mapCategoryToJapanese(lure.category);
    const weightG = primaryVariation?.weightG;
    const buoyancy = getVariationBuoyancy(lure, primaryVariation);
    const buoyancyCode = mapBuoyancyToShortCode(buoyancy);
    const materialShort = mapBodyMaterialToShort(lure.bodyMaterial);
    const hasLip = lure.lipType !== 'lipless';

    const buoyancyColors = getBuoyancyColors(buoyancy);
    const materialColors = getMaterialBadgeColors(lure.bodyMaterial);

    const gradId = `lure-grad-${uid}`;
    const bgGradId = `lure-bg-${uid}`;
    const gridId = `lure-grid-${uid}`;

    // 全長(mm)を視覚的な相対長さに反映（20mm〜75mm）
    const clampedLen = Math.min(75, Math.max(20, visualLengthMm(lure, lengthMm, weightG)));
    const lenRatio = (clampedLen - 20) / (75 - 20); // 0.0 〜 1.0
    const lengthLabel = lengthMm !== undefined ? `${lengthMm}mm` : '全長非公表';

    if (variant === 'card') {
      const viewW = 220;
      const viewH = 180;
      const bodyLen = Math.round(92 + lenRatio * 56); // 92px 〜 148px
      const bodyH = Math.round(24 + lenRatio * 7);
      const startX = Math.round((viewW - bodyLen) / 2 + 6);
      const centerY = 86;
      const scaleY = 136;

      const badgeFontSize = 9.5;
      const buoyBadgeW = estimateBadgeWidth(buoyancyCode, badgeFontSize, 8);
      const matBadgeW = estimateBadgeWidth(materialShort, badgeFontSize, 7);
      const weightLabel = weightG !== undefined ? `${weightG}g` : '-';
      const weightBadgeW = estimateBadgeWidth(weightLabel, badgeFontSize, 7);

      const ticks = 5;

      return (
        <svg
          viewBox={`0 0 ${viewW} ${viewH}`}
          width="100%"
          height="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${lure.name} ${categoryLabel}図解 ${lengthLabel} 自重${weightLabel} ${buoyancyCode}`}
          style={{ display: 'block', width: '100%', height: '100%' }}
        >
          <defs>
            <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0E1B33" />
              <stop offset="100%" stopColor="#17305A" />
            </linearGradient>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={buoyancyColors.bodyStart} />
              <stop offset="100%" stopColor={buoyancyColors.bodyEnd} />
            </linearGradient>
            <pattern id={gridId} width="14" height="14" patternUnits="userSpaceOnUse">
              <path
                d="M 14 0 L 0 0 0 14"
                fill="none"
                stroke="rgba(147, 197, 253, 0.05)"
                strokeWidth="0.75"
              />
            </pattern>
          </defs>

          <rect x="0" y="0" width={viewW} height={viewH} fill={`url(#${bgGradId})`} />
          <rect x="0" y="0" width={viewW} height={viewH} fill={`url(#${gridId})`} />

          {/* 水面イメージライン */}
          <path
            d="M 0 118 Q 55 110 110 118 T 220 118"
            fill="none"
            stroke="rgba(56, 189, 248, 0.12)"
            strokeWidth="1.2"
          />

          {/* 上部左: 浮力バッジ + 素材バッジ */}
          <g transform="translate(10, 10)">
            <rect width={buoyBadgeW} height="19" rx="9.5" fill={buoyancyColors.badgeBg} />
            <text
              x={buoyBadgeW / 2}
              y="13"
              textAnchor="middle"
              fontSize={badgeFontSize}
              fontWeight="700"
              fill={buoyancyColors.badgeText}
            >
              {buoyancyCode}
            </text>
            <g transform={`translate(${buoyBadgeW + 5}, 0)`}>
              <rect width={matBadgeW} height="19" rx="9.5" fill={materialColors.bg} />
              <text
                x={matBadgeW / 2}
                y="13"
                textAnchor="middle"
                fontSize={badgeFontSize}
                fontWeight="600"
                fill={materialColors.text}
              >
                {materialShort}
              </text>
            </g>
          </g>

          {/* 上部右: ウエイトバッジ */}
          <g transform={`translate(${viewW - weightBadgeW - 10}, 10)`}>
            <rect
              width={weightBadgeW}
              height="19"
              rx="9.5"
              fill="rgba(255, 255, 255, 0.1)"
              stroke="rgba(255, 255, 255, 0.16)"
              strokeWidth="0.8"
            />
            <text
              x={weightBadgeW / 2}
              y="13"
              textAnchor="middle"
              fontSize={badgeFontSize}
              fontWeight="700"
              fill="#F1F5F9"
            >
              {weightLabel}
            </text>
          </g>

          {/* ルアーシルエット（種別ごとに形状を描き分け） */}
          <LureSilhouette
            category={lure.category}
            startX={startX}
            centerY={centerY}
            bodyLength={bodyLen}
            bodyHeight={bodyH}
            hasLip={hasLip}
            gradId={gradId}
            strokeColor={buoyancyColors.stroke}
          />

          {/* 全長スケールバー */}
          <line
            x1={startX}
            y1={scaleY}
            x2={startX + bodyLen}
            y2={scaleY}
            stroke="#9FB3D1"
            strokeWidth="1.2"
          />
          {Array.from({ length: ticks + 1 }).map((_, idx) => {
            const tx = startX + (bodyLen * idx) / ticks;
            const isEnd = idx === 0 || idx === ticks;
            return (
              <line
                key={idx}
                x1={tx}
                y1={scaleY - (isEnd ? 4.5 : 2.5)}
                x2={tx}
                y2={scaleY + (isEnd ? 4.5 : 2.5)}
                stroke="#9FB3D1"
                strokeWidth={isEnd ? '1.3' : '0.9'}
              />
            );
          })}

          <text
            x={startX + bodyLen / 2}
            y={scaleY + 18}
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="#EEF4FF"
          >
            {lengthMm !== undefined ? `${lengthMm}mm` : categoryLabel}
            {primaryVariation?.name ? ` (${primaryVariation.name})` : ''}
          </text>
        </svg>
      );
    }

    // Detail view (LurePageLayout)
    const viewW = 480;
    const viewH = 300;
    const bodyLen = Math.round(190 + lenRatio * 130); // 190px 〜 320px
    const bodyH = Math.round(48 + lenRatio * 14);
    const startX = Math.round((viewW - bodyLen) / 2 + 12);
    const centerY = 148;
    const scaleY = 232;

    const badgeFontSize = 11.5;
    const buoyLabel = `浮力: ${buoyancyCode}`;
    const matLabel = `素材: ${materialShort}`;
    const weightLabel = weightG !== undefined ? `自重 ${weightG}g` : '自重 -';
    const buoyBadgeW = estimateBadgeWidth(buoyLabel, badgeFontSize, 10);
    const matBadgeW = estimateBadgeWidth(matLabel, badgeFontSize, 10);
    const weightBadgeW = estimateBadgeWidth(weightLabel, badgeFontSize, 10);

    const ticks = 10;

    return (
      <Box
        sx={{
          width: '100%',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 2.5,
          overflow: 'hidden',
          bgcolor: '#0E1B33',
          boxShadow: '0 6px 20px rgba(14, 27, 51, 0.16)',
        }}
      >
        <svg
          viewBox={`0 0 ${viewW} ${viewH}`}
          width="100%"
          height="auto"
          role="img"
          aria-label={`${lure.name} ${categoryLabel}図解 ${lengthLabel} ${weightLabel} ${buoyLabel}`}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        >
          <defs>
            <linearGradient id={bgGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0D1930" />
              <stop offset="100%" stopColor="#1A3563" />
            </linearGradient>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={buoyancyColors.bodyStart} />
              <stop offset="100%" stopColor={buoyancyColors.bodyEnd} />
            </linearGradient>
            <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M 20 0 L 0 0 0 20"
                fill="none"
                stroke="rgba(147, 197, 253, 0.05)"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect x="0" y="0" width={viewW} height={viewH} fill={`url(#${bgGradId})`} />
          <rect x="0" y="0" width={viewW} height={viewH} fill={`url(#${gridId})`} />

          {/* 水面イメージライン */}
          <path
            d="M 0 198 Q 120 184 240 198 T 480 198"
            fill="none"
            stroke="rgba(56, 189, 248, 0.12)"
            strokeWidth="1.5"
          />
          <path
            d="M 0 208 Q 120 196 240 208 T 480 208"
            fill="none"
            stroke="rgba(52, 211, 153, 0.08)"
            strokeWidth="1.2"
          />

          {/* 上部左: 浮力・素材バッジ */}
          <g transform="translate(16, 14)">
            <rect width={buoyBadgeW} height="25" rx="12.5" fill={buoyancyColors.badgeBg} />
            <text
              x={buoyBadgeW / 2}
              y="16.5"
              textAnchor="middle"
              fontSize={badgeFontSize}
              fontWeight="700"
              fill={buoyancyColors.badgeText}
            >
              {buoyLabel}
            </text>
            <g transform={`translate(${buoyBadgeW + 8}, 0)`}>
              <rect width={matBadgeW} height="25" rx="12.5" fill={materialColors.bg} />
              <text
                x={matBadgeW / 2}
                y="16.5"
                textAnchor="middle"
                fontSize={badgeFontSize}
                fontWeight="600"
                fill={materialColors.text}
              >
                {matLabel}
              </text>
            </g>
          </g>

          {/* 上部右: 自重バッジ */}
          <g transform={`translate(${viewW - weightBadgeW - 16}, 14)`}>
            <rect
              width={weightBadgeW}
              height="25"
              rx="12.5"
              fill="rgba(255, 255, 255, 0.1)"
              stroke="rgba(255, 255, 255, 0.18)"
              strokeWidth="1"
            />
            <text
              x={weightBadgeW / 2}
              y="16.5"
              textAnchor="middle"
              fontSize={badgeFontSize}
              fontWeight="700"
              fill="#F8FAFC"
            >
              {weightLabel}
            </text>
          </g>

          {/* ルアーシルエット（種別ごとに形状を描き分け） */}
          <LureSilhouette
            category={lure.category}
            startX={startX}
            centerY={centerY}
            bodyLength={bodyLen}
            bodyHeight={bodyH}
            hasLip={hasLip}
            gradId={gradId}
            strokeColor={buoyancyColors.stroke}
          />

          {/* ガイド破線（ノーズ・テールからスケールバーへ） */}
          <line
            x1={startX}
            y1={centerY + bodyH * 0.55}
            x2={startX}
            y2={scaleY - 7}
            stroke="rgba(159, 179, 209, 0.45)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1={startX + bodyLen}
            y1={centerY + bodyH * 0.35}
            x2={startX + bodyLen}
            y2={scaleY - 7}
            stroke="rgba(159, 179, 209, 0.45)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* 全長スケールバー */}
          <line
            x1={startX}
            y1={scaleY}
            x2={startX + bodyLen}
            y2={scaleY}
            stroke="#A9BCDB"
            strokeWidth="1.5"
          />
          {Array.from({ length: ticks + 1 }).map((_, idx) => {
            const tx = startX + (bodyLen * idx) / ticks;
            const isEnd = idx === 0 || idx === ticks;
            const isHalf = idx === ticks / 2;
            const tickH = isEnd ? 6 : isHalf ? 4.5 : 2.5;
            return (
              <line
                key={idx}
                x1={tx}
                y1={scaleY - tickH}
                x2={tx}
                y2={scaleY + tickH}
                stroke="#A9BCDB"
                strokeWidth={isEnd ? '1.5' : '1'}
              />
            );
          })}

          <text
            x={startX + bodyLen / 2}
            y={scaleY + 22}
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="#EEF4FF"
          >
            {lengthMm !== undefined ? `全長 ${lengthMm} mm` : `${categoryLabel}（全長非公表）`}
            {weightG !== undefined ? ` / ${weightG} g` : ''}
            {primaryVariation?.depthRange ? ` / レンジ ${primaryVariation.depthRange}` : ''}
          </text>

          {/* 下部補足 */}
          <text x="16" y={viewH - 12} fontSize="10.5" fill="#9FB3D1">
            {lure.variations.length > 1
              ? `代表モデル: ${primaryVariation?.name || '-'}（全${lure.variations.length}サイズ展開）`
              : `モデル: ${primaryVariation?.name || '-'}`}
          </text>
        </svg>
      </Box>
    );
  }
);

LureSpecDiagram.displayName = 'LureSpecDiagram';

export const LureVisual: React.FC<LureVisualProps> = React.memo(({ lure, variant }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageSrc = lure.image?.trim() || null;
  const imageError = Boolean(imageSrc && failedSrc === imageSrc);

  const hasValidImage = Boolean(
    imageSrc && imageSrc !== '/images/placeholder.png' && !imageError
  );

  if (variant === 'card') {
    if (hasValidImage && imageSrc) {
      return (
        <Box
          component="img"
          alt={lure.nameJa || lure.name}
          src={imageSrc}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(imageSrc)}
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      );
    }

    return <LureSpecDiagram lure={lure} variant="card" />;
  }

  if (hasValidImage && imageSrc) {
    return (
      <Box>
        <CardMedia
          component="img"
          image={imageSrc}
          alt={lure.nameJa || lure.name}
          onError={() => setFailedSrc(imageSrc)}
          sx={{
            width: '100%',
            maxHeight: 400,
            objectFit: 'contain',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 2.5,
            bgcolor: '#FFFFFF',
          }}
        />
        {lure.imageSourceUrl && (
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: 'block', mt: 0.75, textAlign: 'right', opacity: 0.85 }}
          >
            画像出典:{' '}
            <Link
              href={lure.imageSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              color="inherit"
              underline="hover"
            >
              公式サイト
            </Link>
          </Typography>
        )}
      </Box>
    );
  }

  return <LureSpecDiagram lure={lure} variant="detail" />;
});

LureVisual.displayName = 'LureVisual';
