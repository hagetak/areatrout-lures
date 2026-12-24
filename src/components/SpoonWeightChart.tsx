'use client';

import React from 'react';
import { Box, Paper, Typography, Chip } from '@mui/material';
import TouchAppIcon from '@mui/icons-material/TouchApp';
import ScaleIcon from '@mui/icons-material/Scale';
import { SpoonWeightChartData } from '../../lib/spoonWeights';

interface SpoonWeightChartProps {
  data: SpoonWeightChartData;
}

// メーカーごとのアクセントカラーパレット
const BRAND_COLORS: Record<string, string> = {
  forest: '#1D4E89', // ポンドブルー
  valkein: '#D9480F', // 放流オレンジ
  nories: '#15803D', // フォレストグリーン
  alfred: '#7C3AED', // バイオレット
  mukai: '#0E7490', // ターコイズ
  ivyline: '#C2410C', // アンバー
  smith: '#B91C1C', // クリムゾン
};

const DEFAULT_COLOR = '#1D4E89';

export const SpoonWeightChart: React.FC<SpoonWeightChartProps> = ({ data }) => {
  const { minWeight, maxWeight, brands, totalSpoons, totalVariations } = data;

  const labelWidth = 140;
  const marginRight = 36;
  const marginTop = 48;
  const marginBottom = 40;
  const rowHeight = 52;
  const totalWidth = 960;
  const plotWidth = totalWidth - labelWidth - marginRight;
  const totalHeight = marginTop + brands.length * rowHeight + marginBottom;

  const getX = (weight: number): number => {
    return labelWidth + ((weight - minWeight) / (maxWeight - minWeight)) * plotWidth;
  };

  // 0.1g 刻みの目盛り線リスト
  const tickWeights: number[] = [];
  for (let w = minWeight; w <= maxWeight + 0.001; w = Math.round((w + 0.1) * 10) / 10) {
    tickWeights.push(w);
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 3 },
        borderRadius: 2,
        bgcolor: 'background.paper',
        boxShadow: '0 2px 10px rgba(29, 78, 137, 0.06)',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          mb: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <ScaleIcon color="primary" fontSize="small" />
          <Typography variant="h6" component="h3" sx={{ fontWeight: 700 }}>
            メーカー横断 スプーン重さ早見表（0.1g刻み）
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Chip
            size="small"
            label={`${brands.length}メーカー`}
            variant="outlined"
            color="primary"
          />
          <Chip
            size="small"
            label={`${totalSpoons}シリーズ / 全${totalVariations}サイズ`}
            sx={{ bgcolor: 'rgba(29, 78, 137, 0.08)', color: 'primary.main', fontWeight: 600 }}
          />
        </Box>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        横軸は0.1g刻みのウエイト展開です。
        各メーカー行の<strong>点をタップ・クリックすると、そのスプーンの詳細スペックへ移動</strong>します。
        重なりがあるウエイトは上下に並べて表示しています。
      </Typography>

      {/* 横スクロール対応のSVGコンテナ */}
      <Box
        sx={{
          width: '100%',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          border: '1px solid',
          borderColor: 'divider',
          borderRadius: 1.5,
          bgcolor: '#FFFFFF',
        }}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${totalWidth} ${totalHeight}`}
          sx={{
            minWidth: 840,
            width: '100%',
            height: 'auto',
            display: 'block',
            '& .spoon-point': {
              transition: 'transform 0.15s ease, r 0.15s ease, stroke-width 0.15s ease',
              cursor: 'pointer',
            },
            '& .spoon-point:hover': {
              r: 9,
              stroke: '#D9480F',
              strokeWidth: 2.5,
            },
            '& .brand-label:hover text': {
              fill: '#1D4E89',
              textDecoration: 'underline',
            },
          }}
        >
          {/* 目盛り・グリッド背景 */}
          <defs>
            <linearGradient id="chartHeaderGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </linearGradient>
          </defs>

          {/* 行背景（偶数行ストライプ） */}
          {brands.map((brand, idx) => {
            const y = marginTop + idx * rowHeight;
            const isEven = idx % 2 === 0;
            return (
              <rect
                key={`row-bg-${brand.brandId}`}
                x={0}
                y={y}
                width={totalWidth}
                height={rowHeight}
                fill={isEven ? '#FFFFFF' : '#F8FAFC'}
              />
            );
          })}

          {/* 縦グリッド線（0.1g 刻み） */}
          {tickWeights.map((w) => {
            const x = getX(w);
            const is1g = Math.abs(w % 1) < 0.001;
            const is05g = Math.abs(w % 0.5) < 0.001;

            let strokeColor = '#EEF2F6';
            let strokeWidth = 1;
            let strokeDash = '2,2';

            if (is1g) {
              strokeColor = '#94A3B8';
              strokeWidth = 1.5;
              strokeDash = 'none';
            } else if (is05g) {
              strokeColor = '#CBD5E1';
              strokeWidth = 1.2;
              strokeDash = 'none';
            }

            return (
              <g key={`tick-grid-${w}`}>
                <line
                  x1={x}
                  y1={marginTop - 8}
                  x2={x}
                  y2={marginTop + brands.length * rowHeight + 8}
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDash}
                />
                {/* 0.5g / 1.0g の数値ラベル（上部と下部） */}
                {is05g && (
                  <>
                    <text
                      x={x}
                      y={marginTop - 16}
                      textAnchor="middle"
                      fontSize={is1g ? '13' : '11'}
                      fontWeight={is1g ? '800' : '600'}
                      fill={is1g ? '#1E293B' : '#475569'}
                    >
                      {w.toFixed(1)}g
                    </text>
                    <text
                      x={x}
                      y={marginTop + brands.length * rowHeight + 24}
                      textAnchor="middle"
                      fontSize={is1g ? '12' : '10'}
                      fontWeight={is1g ? '700' : '500'}
                      fill={is1g ? '#1E293B' : '#64748B'}
                    >
                      {w.toFixed(1)}g
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* 行区切り水平線およびメーカーヘッダー */}
          {brands.map((brand, idx) => {
            const y = marginTop + idx * rowHeight;
            const centerY = y + rowHeight / 2;
            const brandColor = BRAND_COLORS[brand.brandId] || DEFAULT_COLOR;

            return (
              <g key={`row-${brand.brandId}`}>
                {/* 行中央のガイド線 */}
                <line
                  x1={labelWidth}
                  y1={centerY}
                  x2={totalWidth - marginRight}
                  y2={centerY}
                  stroke="#E2E8F0"
                  strokeWidth={1}
                />

                {/* メーカー名（クリックでメーカーページへ） */}
                <a
                  href={`/brands/${brand.brandSlug}/`}
                  className="brand-label"
                  title={`${brand.brandName}のページを見る`}
                >
                  {/* ブランドカラーのバッジドット */}
                  <circle cx={labelWidth - 124} cy={centerY} r={4.5} fill={brandColor} />
                  <text
                    x={labelWidth - 112}
                    y={centerY + 5}
                    textAnchor="start"
                    fontSize="13.5"
                    fontWeight="700"
                    fill="#1E293B"
                  >
                    {brand.brandName}
                  </text>
                  <text
                    x={labelWidth - 12}
                    y={centerY + 4}
                    textAnchor="end"
                    fontSize="11"
                    fontWeight="500"
                    fill="#64748B"
                  >
                    ({brand.points.length})
                  </text>
                </a>

                {/* このメーカーの各スプーンの点 */}
                {brand.points.map((point, ptIdx) => {
                  const cx = getX(point.weightG);
                  const cy = centerY + point.offsetY;

                  return (
                    <a
                      key={`${point.lureSlug}-${point.variationName}-${ptIdx}`}
                      href={`/lures/${point.lureSlug}/`}
                      aria-label={`${point.brandName} ${point.lureName} ${point.weightG}g`}
                    >
                      <title>
                        {point.brandName} - {point.lureNameJa || point.lureName} (
                        {point.weightG}g / {point.variationName})
                      </title>
                      <circle
                        className="spoon-point"
                        cx={cx}
                        cy={cy}
                        r={6.5}
                        fill={brandColor}
                        fillOpacity={0.88}
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                      />
                    </a>
                  );
                })}
              </g>
            );
          })}

          {/* 表の外枠境界線 */}
          <line
            x1={labelWidth}
            y1={marginTop - 8}
            x2={labelWidth}
            y2={marginTop + brands.length * rowHeight + 8}
            stroke="#CBD5E1"
            strokeWidth={1.5}
          />
        </Box>
      </Box>

      {/* フッター操作案内 */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          mt: 2,
          p: 1.5,
          bgcolor: 'rgba(29, 78, 137, 0.04)',
          borderRadius: 1,
        }}
      >
        <TouchAppIcon fontSize="small" color="primary" />
        <Typography variant="caption" color="text.secondary">
          ヒント: 横軸の縦線は0.1g刻みです。1.2g・1.5g・1.6g・1.8gなど、エリアで出番の多いウエイト帯に各社が集中している様子が一目でわかります。
        </Typography>
      </Box>
    </Paper>
  );
};
