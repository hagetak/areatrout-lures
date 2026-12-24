'use client';
import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Collapse,
  IconButton,
  Tooltip,
  styled,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { getCardSpecs } from '../../lib/cardSpecs';
import { LureTag } from '../../lib/types';
import type { LureListItem, LureListVariation } from '../../lib/listData';
import Link from 'next/link';
import { LureVisual } from './LureVisual';
import { TagBadge } from './TagBadge';
import {
  formatReleaseDate,
  getEffectiveLureTags,
  getVariationBuoyancy,
  mapBodyMaterialToJapanese,
  mapBuoyancyToShortCode,
  mapTargetFishToJapanese,
} from '../../lib/utils';
import { resolveAmazonUrl, resolveRakutenUrl, AFFILIATE_LINK_REL, EXTERNAL_LINK_REL } from '../../lib/affiliate';
import { useTodayDate } from '../hooks/useTodayDate';
import { AddToBoxButton } from './AddToBoxButton';
import { OwnerBadges } from './OwnerBadges';

interface ExpandMoreProps {
  expand: boolean;
}

const ExpandMore = styled(IconButton, {
  shouldForwardProp: (prop) => prop !== 'expand',
})<ExpandMoreProps>(({ theme, expand }) => ({
  transform: !expand ? 'rotate(0deg)' : 'rotate(180deg)',
  marginLeft: 'auto',
  transition: theme.transitions.create('transform', {
    duration: theme.transitions.duration.shortest,
  }),
}));

interface LureCardProps {
  lure: LureListItem;
  brandName: string;
  matchedVariations?: LureListVariation[];
  selectedTags?: LureTag[];
  onTagClick?: (tag: LureTag) => void;
  /**
   * row: 画面幅が広いと画像を左に置く（一覧の1列表示用）。
   * stacked: 常に画像を上に置く（2〜3列のグリッドで使う。横並びだと本文が入りきらない）。
   */
  layout?: 'row' | 'stacked';
}

export const LureCard: React.FC<LureCardProps> = React.memo(
  ({ lure, brandName, matchedVariations, selectedTags, onTagClick, layout = 'row' }) => {
    const [expanded, setExpanded] = useState(false);
    const today = useTodayDate();
    const effectiveTags = getEffectiveLureTags(lure, today);
    const formattedReleaseDate = formatReleaseDate(lure.releaseDate, lure.releaseYear);
    const displayVariations =
      matchedVariations && matchedVariations.length > 0 ? matchedVariations : lure.variations;
    const firstVariation = displayVariations[0] || lure.variations[0];
    const officialLink = firstVariation?.officialLink || lure.officialProductUrl;
    const amazonLink = resolveAmazonUrl(firstVariation, brandName, lure.nameJa || lure.name);
    const rakutenLink = resolveRakutenUrl(firstVariation, brandName, lure.nameJa || lure.name);

    const handleExpandClick = () => {
      setExpanded(!expanded);
    };

    const stacked = layout === 'stacked';


    return (
      <Card
        sx={{
          display: 'flex',
          flexDirection: stacked ? 'column' : { xs: 'column', sm: 'row' },
          mb: stacked ? 0 : 2,
          width: '100%',
          bgcolor: 'background.paper',
          height: '100%',
          transition: 'box-shadow 0.2s ease, transform 0.2s ease',
          '&:hover': {
            boxShadow: '0 6px 20px rgba(29, 78, 137, 0.12)',
          },
        }}
      >
        {/* 画像（図解）を押しても詳細へ進めるようにする（スマホでいちばん押しやすい場所のため） */}
        <Box
          component={Link}
          href={`/lures/${lure.slug}/`}
          aria-label={`${lure.nameJa || lure.name} の詳細を見る`}
          sx={{
            width: stacked ? '100%' : { xs: '100%', sm: 220 },
            height: stacked ? 180 : { xs: 180, sm: 'auto' },
            minHeight: stacked ? undefined : { sm: 180 },
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: '#0E1B33',
            overflow: 'hidden',
            textDecoration: 'none',
            color: 'inherit',
            '& img, & svg': { transition: 'transform 0.25s ease' },
            '&:hover img, &:hover svg': { transform: 'scale(1.03)' },
          }}
        >
          <LureVisual lure={lure} variant="card" />
        </Box>
        <CardContent
          sx={{
            // minWidth: 0 がないと、長い名前やボタン列が親の幅を超えてはみ出す
            flex: '1 1 auto',
            minWidth: 0,
            p: { xs: 2, sm: 2.25 },
            '&:last-child': { pb: { xs: 2, sm: 2.25 } },
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 1,
              mb: 0.5,
            }}
          >
            <Typography
              variant="caption"
              color="primary.main"
              sx={{ fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}
            >
              {brandName}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              {effectiveTags.length > 0 && (
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                  {effectiveTags.map((tag) => (
                    <TagBadge
                      key={tag}
                      tag={tag}
                      size="compact"
                      active={Boolean(selectedTags?.includes(tag as LureTag))}
                      onClick={onTagClick ? () => onTagClick(tag as LureTag) : undefined}
                    />
                  ))}
                </Box>
              )}
              <AddToBoxButton slug={lure.slug} lureName={lure.nameJa || lure.name} variant="icon" size="small" />
            </Box>
          </Box>

          <Typography component="h2" variant="h6" sx={{ mb: 0.5, fontWeight: 700, overflowWrap: 'anywhere' }}>
            <Link
              href={`/lures/${lure.slug}/`}
              passHref
              style={{ textDecoration: 'none', color: 'inherit' }}
            >
              {lure.nameJa || lure.name}
            </Link>
            {lure.nameJa && lure.nameJa !== lure.name && (
              <Typography
                component="span"
                variant="body2"
                color="text.secondary"
                sx={{ ml: 1, fontWeight: 500 }}
              >
                {lure.name}
              </Typography>
            )}
          </Typography>

          {lure.owner && (
            <Box sx={{ mt: 0.5 }}>
              <OwnerBadges owner={lure.owner} />
            </Box>
          )}

          {/* 目立たせるスペック（スプーンは重さ、プラグは全長・重さ・泳層） */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(4, 1fr)' },
              gap: 1,
              p: 1.25,
              my: 1,
              bgcolor: 'rgba(29, 78, 137, 0.04)',
              borderRadius: 1.5,
              border: '1px solid rgba(29, 78, 137, 0.12)',
            }}
          >
            {getCardSpecs(lure, displayVariations).map((spec) => (
              <Box key={spec.label} sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, mb: 0.25 }}>
                  {spec.label}
                </Typography>
                <Typography
                  variant="body2"
                  title={spec.value}
                  sx={{ fontWeight: 700, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {spec.value}
                </Typography>
              </Box>
            ))}
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', mb: 1, color: 'text.secondary' }}>
            <Typography variant="caption">対象魚: {lure.targetFish.map(mapTargetFishToJapanese).join('・')}</Typography>
            <Typography variant="caption">素材: {mapBodyMaterialToJapanese(lure.bodyMaterial)}</Typography>
            {formattedReleaseDate && <Typography variant="caption">発売: {formattedReleaseDate}</Typography>}
          </Box>

          {displayVariations.length > 0 && (
            <Box sx={{ mb: 1.5 }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  py: 0.25,
                }}
                onClick={handleExpandClick}
              >
                <Typography variant="body2" component="div" sx={{ fontWeight: 700 }}>
                  {matchedVariations ? (
                    <Tooltip
                      title="今の絞り込み条件（全長・自重・浮力など）に合うサイズだけを出しています"
                      arrow
                      placement="top"
                      enterTouchDelay={50}
                    >
                      <Box
                        component="span"
                        sx={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 0.25,
                          cursor: 'help',
                          textDecoration: 'underline dotted',
                          textUnderlineOffset: '3px',
                        }}
                      >
                        条件一致サイズ
                        <InfoOutlinedIcon sx={{ fontSize: '0.95rem', color: 'text.secondary' }} />
                      </Box>
                    </Tooltip>
                  ) : (
                    'サイズ展開'
                  )}
                </Typography>
                <Typography variant="body2" sx={{ ml: 0.75, color: 'text.secondary' }}>
                  ({displayVariations.length}件)
                </Typography>
                <ExpandMore expand={expanded} aria-expanded={expanded} aria-label="サイズ展開を表示">
                  <ExpandMoreIcon fontSize="small" />
                </ExpandMore>
              </Box>
              <Collapse in={expanded} timeout="auto" unmountOnExit>
                <Box component="ul" sx={{ pl: 2.5, mt: 0.5, mb: 0, listStyleType: 'disc' }}>
                  {displayVariations.map((v) => {
                    const code = mapBuoyancyToShortCode(getVariationBuoyancy(lure, v));
                    return (
                      <li key={v.name}>
                        <Typography variant="body2" component="span">
                          <strong>{v.name}</strong> [{code}]: {v.lengthMm !== undefined ? `${v.lengthMm}mm / ` : ''}{v.weightG}g
                          {v.depthRange ? ` / レンジ ${v.depthRange}` : ''}
                          {v.hookSize ? ` / フック ${v.hookSize}` : ''}
                        </Typography>
                      </li>
                    );
                  })}
                </Box>
              </Collapse>
            </Box>
          )}

          {/* ボタン: 詳細を見るを主役にし、購入・公式はその横（スマホでは下）にまとめる */}
          <Box
            sx={{
              mt: 'auto',
              pt: 1.5,
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'stretch', sm: 'center' },
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            <Button
              variant="contained"
              color="primary"
              size="small"
              component={Link}
              href={`/lures/${lure.slug}/`}
              endIcon={<ArrowForwardIcon fontSize="small" />}
              sx={{ fontWeight: 700, py: { xs: 0.9, sm: 0.6 }, px: 2, flexShrink: 0 }}
            >
              詳細を見る
            </Button>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              <Button
                variant="outlined"
                size="small"
                href={amazonLink}
                target="_blank"
                rel={AFFILIATE_LINK_REL}
                startIcon={<OpenInNewIcon sx={{ fontSize: '0.85rem' }} />}
                sx={{ flex: { xs: 1, sm: 'none' }, fontSize: '0.75rem', py: 0.6, px: 1.25, whiteSpace: 'nowrap' }}
              >
                Amazon
              </Button>
              <Button
                variant="outlined"
                size="small"
                color="secondary"
                href={rakutenLink}
                target="_blank"
                rel={AFFILIATE_LINK_REL}
                startIcon={<OpenInNewIcon sx={{ fontSize: '0.85rem' }} />}
                sx={{ flex: { xs: 1, sm: 'none' }, fontSize: '0.75rem', py: 0.6, px: 1.25, whiteSpace: 'nowrap' }}
              >
                楽天
              </Button>
              {officialLink && (
                <Button
                  variant="text"
                  size="small"
                  href={officialLink}
                  target="_blank"
                  rel={EXTERNAL_LINK_REL}
                  startIcon={<OpenInNewIcon sx={{ fontSize: '0.85rem' }} />}
                  sx={{ fontSize: '0.75rem', py: 0.6, px: 1, color: 'text.secondary', whiteSpace: 'nowrap', minWidth: 'auto' }}
                >
                  公式
                </Button>
              )}
            </Box>
          </Box>
        </CardContent>
      </Card>
    );
  }
);

LureCard.displayName = 'LureCard';
