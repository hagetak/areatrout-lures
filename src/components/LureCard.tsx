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
  Chip,
  Tooltip,
  styled,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { LureTag } from '../../lib/types';
import type { LureListItem, LureListVariation } from '../../lib/listData';
import Link from 'next/link';
import { LureVisual } from './LureVisual';
import { TagBadge } from './TagBadge';
import {
  formatLengthRange,
  mapCategoryToJapanese,
  formatReleaseDate,
  formatWeightRange,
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

    const buoyancyCodes = Array.from(
      new Set(displayVariations.map((v) => mapBuoyancyToShortCode(getVariationBuoyancy(lure, v))))
    );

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
        <Box
          sx={{
            width: stacked ? '100%' : { xs: '100%', sm: 220 },
            height: stacked ? 180 : { xs: 180, sm: 'auto' },
            minHeight: stacked ? undefined : { sm: 175 },
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: '#0E1B33',
            overflow: 'hidden',
          }}
        >
          <LureVisual lure={lure} variant="card" />
        </Box>
        <CardContent
          sx={{
            // minWidth: 0 がないと、長い名前やボタン列が親の幅を超えてはみ出す
            flex: '1 1 auto',
            minWidth: 0,
            p: 2.25,
            '&:last-child': { pb: 2.25 },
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

          {/* スペック要約チップ */}
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, my: 0.75 }}>
            <Chip
              label={`浮力: ${buoyancyCodes.join(' / ')}`}
              size="small"
              sx={{ bgcolor: '#E8EFF8', color: '#1D4E89', fontWeight: 700, fontSize: '0.74rem' }}
            />
            <Chip
              label={mapCategoryToJapanese(lure.category)}
              size="small"
              sx={{ bgcolor: '#FFF1E8', color: '#A93A0C', fontWeight: 700, fontSize: '0.74rem' }}
            />
            {formatLengthRange(displayVariations) !== '-' && (
              <Chip
                label={`全長 ${formatLengthRange(displayVariations)}`}
                size="small"
                variant="outlined"
                sx={{ fontSize: '0.74rem' }}
              />
            )}
            <Chip
              label={`自重 ${formatWeightRange(displayVariations)}`}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.74rem' }}
            />
            <Chip
              label={mapBodyMaterialToJapanese(lure.bodyMaterial)}
              size="small"
              variant="outlined"
              sx={{ fontSize: '0.74rem' }}
            />
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', mb: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              対象魚: {lure.targetFish.map(mapTargetFishToJapanese).join('・')}
            </Typography>
            {formattedReleaseDate && (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                発売: {formattedReleaseDate}
              </Typography>
            )}
          </Box>

          {displayVariations.length > 0 && (
            <Box sx={{ mt: 0.5 }}>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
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

          <Box sx={{ mt: 'auto', pt: 2, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" size="small" component={Link} href={`/lures/${lure.slug}/`}>
              詳細を見る
            </Button>
            {officialLink && (
              <Button
                variant="outlined"
                size="small"
                href={officialLink}
                target="_blank"
                rel={EXTERNAL_LINK_REL}
                startIcon={<OpenInNewIcon />}
              >
                公式サイト
              </Button>
            )}
            <Button
              variant="contained"
              size="small"
              href={amazonLink}
              target="_blank"
              rel={AFFILIATE_LINK_REL}
              startIcon={<OpenInNewIcon />}
              color="primary"
            >
              Amazon
            </Button>
            <Button
              variant="contained"
              size="small"
              href={rakutenLink}
              target="_blank"
              rel={AFFILIATE_LINK_REL}
              startIcon={<OpenInNewIcon />}
              color="secondary"
            >
              楽天
            </Button>
          </Box>
        </CardContent>
      </Card>
    );
  }
);

LureCard.displayName = 'LureCard';
