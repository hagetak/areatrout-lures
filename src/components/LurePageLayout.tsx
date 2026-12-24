import React from 'react';
import { toLureListItem } from '../../lib/listData';
import {
  Container,
  Box,
  Typography,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  Chip,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { Brand, Lure, LureVariation } from '../../lib/types';
import { getAllBrands, getAllLures } from '../../lib/data';
import { getSimilarWeightSpoons } from '../../lib/spoonWeights';
import { AppLink } from './AppLink';
import { Breadcrumbs } from './Breadcrumbs';
import { LureCard } from './LureCard';
import { LureVisual } from './LureVisual';
import { LureTagList } from './LureTagList';
import { ShareButtons } from './ShareButtons';
import { OwnerBadges, OwnerComment } from './OwnerBadges';
import { getOwnerEntry, toOwnerBadges } from '../../lib/owner';
import {
  SITE_NAME,
  SITE_URL,
  formatHookSpec,
  formatReleaseDate,
  getVariationBuoyancy,
  mapActionTypeToJapanese,
  mapBodyMaterialToJapanese,
  mapBuoyancyToJapanese,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
  mapColorTypeToJapanese,
  mapLipTypeToJapanese,
  mapRetrieveStyleToJapanese,
  mapSwimRangeToJapanese,
  mapTargetFishToJapanese,
  mapWeightSystemToJapanese,
} from '../../lib/utils';
import { getColorDotHex } from '../../lib/labels';
import { resolveAmazonUrl, resolveRakutenUrl, AFFILIATE_LINK_REL, EXTERNAL_LINK_REL } from '../../lib/affiliate';

export interface RelatedLureItem {
  lure: Lure;
  brandName: string;
}

interface LurePageLayoutProps {
  lure: Lure;
  brand: Brand;
  relatedLures?: RelatedLureItem[];
  sameBrandLures?: RelatedLureItem[];
  similarWeightSpoons?: {
    lure: Lure;
    brandName: string;
    matchedVariations?: LureVariation[];
  }[];
  children: React.ReactNode;
}

export const LurePageLayout: React.FC<LurePageLayoutProps> = ({
  lure,
  brand,
  relatedLures,
  sameBrandLures,
  similarWeightSpoons,
  children,
}) => {
  const similarSpoons =
    similarWeightSpoons ??
    (lure.category === 'spoon' ? getSimilarWeightSpoons(lure, getAllLures(), getAllBrands(), 6) : []);

  const firstVariation = lure.variations[0];
  const officialUrl = lure.officialProductUrl || firstVariation?.officialLink || brand.website;
  const searchName = lure.nameJa || lure.name;
  const primaryAmazonUrl = resolveAmazonUrl(firstVariation, brand.name, searchName);
  const primaryRakutenUrl = resolveRakutenUrl(firstVariation, brand.name, searchName);
  const formattedReleaseDate = formatReleaseDate(lure.releaseDate, lure.releaseYear);
  const hookSpec = formatHookSpec(lure);
  const ownerEntry = getOwnerEntry(lure.slug);

  const breadcrumbItems = [
    { label: 'ルアー一覧', href: '/lures/' },
    { label: lure.nameJa || lure.name, href: `/lures/${lure.slug}/` },
  ];

  return (
    <Container maxWidth="lg">
      <Breadcrumbs items={breadcrumbItems} />
      <Box sx={{ my: 4 }}>
        {/* Lure Header */}
        <Box component="header" sx={{ mb: 4 }}>
          <Grid container spacing={4}>
            <Grid size={{ xs: 12, md: 6 }}>
              <LureVisual lure={lure} variant="detail" />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <LureTagList lure={lure} size="medium" />
              <Typography variant="h3" component="h1" gutterBottom>
                {lure.nameJa || lure.name}
              </Typography>
              {lure.nameJa && lure.nameJa !== lure.name && (
                <Typography variant="subtitle1" color="text.secondary" sx={{ mt: -1, mb: 1 }}>
                  {lure.name}
                </Typography>
              )}
              <Typography variant="h6" component="h2" color="text.secondary" gutterBottom>
                メーカー: <AppLink href={`/brands/${brand.slug}/`}>{brand.name}</AppLink>
                {brand.nameJa && brand.nameJa !== brand.name ? `（${brand.nameJa}）` : ''}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                種別: {mapCategoryToJapanese(lure.category)} / 浮力:{' '}
                {mapBuoyancyToJapanese(lure.buoyancy)} / 素材:{' '}
                {mapBodyMaterialToJapanese(lure.bodyMaterial)}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                対象魚: {lure.targetFish.map(mapTargetFishToJapanese).join('・')}
                {formattedReleaseDate ? ` / 発売: ${formattedReleaseDate}` : ''}
              </Typography>
              {ownerEntry && (
                <Box sx={{ mt: 2 }}>
                  <OwnerBadges owner={toOwnerBadges(ownerEntry)} size="medium" />
                  <OwnerComment comment={ownerEntry.comment} />
                </Box>
              )}

              <Box sx={{ mt: 3, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                <Button
                  variant="contained"
                  color="primary"
                  href={primaryAmazonUrl}
                  target="_blank"
                  rel={AFFILIATE_LINK_REL}
                  startIcon={<OpenInNewIcon />}
                >
                  Amazonで探す
                </Button>
                <Button
                  variant="contained"
                  color="secondary"
                  href={primaryRakutenUrl}
                  target="_blank"
                  rel={AFFILIATE_LINK_REL}
                  startIcon={<OpenInNewIcon />}
                >
                  楽天市場で探す
                </Button>
                {officialUrl && (
                  <Button
                    variant="outlined"
                    href={officialUrl}
                    target="_blank"
                    rel={EXTERNAL_LINK_REL}
                    startIcon={<OpenInNewIcon />}
                  >
                    公式サイト
                  </Button>
                )}
              </Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: 'block', mt: 1.5 }}
              >
                ※ Amazonのアソシエイトとして、{SITE_NAME}は適格販売により収入を得ています。
              </Typography>
              <ShareButtons
                title={lure.nameJa && lure.nameJa !== lure.name ? `${lure.name}（${lure.nameJa}）` : lure.name}
                brandName={brand.name}
                url={`${SITE_URL}/lures/${lure.slug}/`}
              />
            </Grid>
          </Grid>
        </Box>

        {/* Specs Section */}
        <Box component="section" sx={{ my: 4 }}>
          <Typography variant="h4" component="h2" gutterBottom>
            基本スペック
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ mb: 4 }}>
            <Table>
              <TableBody>
                <TableRow>
                  <TableCell component="th" scope="row" sx={{ width: { xs: '36%', sm: '28%' }, fontWeight: 700 }}>
                    メーカー
                  </TableCell>
                  <TableCell>
                    <AppLink href={`/brands/${brand.slug}/`}>
                      {brand.name}
                      {brand.nameJa && brand.nameJa !== brand.name ? `（${brand.nameJa}）` : ''}
                    </AppLink>
                  </TableCell>
                </TableRow>
                <TableRow>
                  <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>カテゴリ</TableCell>
                  <TableCell>{mapCategoryToJapanese(lure.category)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>代表浮力タイプ</TableCell>
                  <TableCell>{mapBuoyancyToJapanese(lure.buoyancy)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>ボディ素材</TableCell>
                  <TableCell>{mapBodyMaterialToJapanese(lure.bodyMaterial)}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>対象魚</TableCell>
                  <TableCell>{lure.targetFish.map(mapTargetFishToJapanese).join('・')}</TableCell>
                </TableRow>
                {lure.actionType && lure.actionType.length > 0 && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>アクション特性</TableCell>
                    <TableCell>{lure.actionType.map(mapActionTypeToJapanese).join(' / ')}</TableCell>
                  </TableRow>
                )}
                {lure.lipType && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>リップ形状</TableCell>
                    <TableCell>{mapLipTypeToJapanese(lure.lipType)}</TableCell>
                  </TableRow>
                )}
                {lure.weightSystem && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>重心システム</TableCell>
                    <TableCell>{mapWeightSystemToJapanese(lure.weightSystem)}</TableCell>
                  </TableRow>
                )}
                {lure.swimRange && lure.swimRange.length > 0 && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>得意な泳層</TableCell>
                    <TableCell>{lure.swimRange.map(mapSwimRangeToJapanese).join('・')}</TableCell>
                  </TableRow>
                )}
                {lure.retrieveStyle && lure.retrieveStyle.length > 0 && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>得意な操作・リトリーブ</TableCell>
                    <TableCell>{lure.retrieveStyle.map(mapRetrieveStyleToJapanese).join('・')}</TableCell>
                  </TableRow>
                )}
                {hookSpec && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>標準フック仕様</TableCell>
                    <TableCell>{hookSpec}</TableCell>
                  </TableRow>
                )}
                {formattedReleaseDate && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>発売日</TableCell>
                    <TableCell>{formattedReleaseDate}</TableCell>
                  </TableRow>
                )}
                {lure.referencePriceJpy && (
                  <TableRow>
                    <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>参考定価（税込目安）</TableCell>
                    <TableCell>¥{lure.referencePriceJpy.toLocaleString()}〜</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        {/* Variations Section */}
        <Box component="section" sx={{ my: 4 }}>
          <Typography variant="h4" component="h2" gutterBottom>
            サイズ・ウエイト展開
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ mb: 4 }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>モデル</TableCell>
                  <TableCell>浮力</TableCell>
                  <TableCell align="right">全長 (mm)</TableCell>
                  <TableCell align="right">自重 (g)</TableCell>
                  <TableCell>潜行レンジ</TableCell>
                  <TableCell>フック / リング</TableCell>
                  <TableCell align="right">購入リンク</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {lure.variations.map((v) => {
                  const amzUrl = resolveAmazonUrl(v, brand.name, searchName);
                  const rakUrl = resolveRakutenUrl(v, brand.name, searchName);
                  const code = mapBuoyancyToShortCode(getVariationBuoyancy(lure, v));
                  const variationRelease = formatReleaseDate(v.releaseDate);
                  return (
                    <TableRow key={v.name}>
                      <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>
                        <Box>{v.name}</Box>
                        {variationRelease && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {variationRelease}発売
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={code}
                          size="small"
                          sx={{ bgcolor: 'rgba(29, 78, 137, 0.1)', color: 'primary.main', fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell align="right">{v.lengthMm !== undefined ? `${v.lengthMm} mm` : '-'}</TableCell>
                      <TableCell align="right">{v.weightG} g</TableCell>
                      <TableCell>{v.depthRange || '-'}</TableCell>
                      <TableCell>
                        {[v.hookSize, v.ringSize ? `Ring ${v.ringSize}` : undefined]
                          .filter(Boolean)
                          .join(' / ') || '-'}
                      </TableCell>
                      <TableCell align="right">
                        <Box
                          sx={{
                            display: 'inline-flex',
                            gap: 1,
                            flexWrap: 'wrap',
                            justifyContent: 'flex-end',
                          }}
                        >
                          <Button
                            variant="contained"
                            size="small"
                            color="primary"
                            href={amzUrl}
                            target="_blank"
                            rel={AFFILIATE_LINK_REL}
                          >
                            Amazon
                          </Button>
                          <Button
                            variant="contained"
                            size="small"
                            color="secondary"
                            href={rakUrl}
                            target="_blank"
                            rel={AFFILIATE_LINK_REL}
                          >
                            楽天
                          </Button>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>

        {/* Colors Section */}
        {lure.colors && lure.colors.length > 0 && (
          <Box component="section" sx={{ my: 4 }}>
            <Typography variant="h4" component="h2" gutterBottom>
              カラーラインナップ（メーカー標準色）
            </Typography>
            <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                {lure.colors.map((c) => (
                  <Chip
                    key={`${c.code || ''}-${c.name}`}
                    label={`${c.code ? `[${c.code}] ` : ''}${c.name}（${mapColorTypeToJapanese(c.colorType)}）`}
                    avatar={
                      <Box
                        sx={{
                          width: 12,
                          height: 12,
                          borderRadius: '50%',
                          bgcolor: getColorDotHex(c.colorType),
                          ml: 1,
                        }}
                      />
                    }
                    variant="outlined"
                    sx={{ bgcolor: 'background.paper', fontWeight: 500 }}
                  />
                ))}
              </Box>
            </Paper>
          </Box>
        )}

        {/* Similar Weight Spoons Section (for spoons only) */}
        {similarSpoons && similarSpoons.length > 0 && (
          <Box component="section" sx={{ my: 4 }}>
            <Box sx={{ mb: 2 }}>
              <Typography variant="h4" component="h2" gutterBottom>
                同じくらいの重さ（±0.2g）の他社スプーン
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {lure.nameJa || lure.name}（
                {lure.variations.map((v) => `${v.weightG}g`).join('・')}
                ）と近いウエイト展開を持つ、他メーカーのスプーンです。ウエイトローテーションや泳ぎ・シルエットの使い分けの比較にどうぞ。
              </Typography>
            </Box>
            <Grid container spacing={3}>
              {similarSpoons.map(({ lure: simLure, brandName: simBrandName, matchedVariations }) => (
                <Grid key={simLure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                  <LureCard
                    lure={toLureListItem(simLure, simBrandName)}
                    brandName={simBrandName}
                    matchedVariations={matchedVariations}
                    layout="stacked"
                  />
                </Grid>
              ))}
            </Grid>
          </Box>
        )}

        {/* Related Lures Section */}
        {relatedLures && relatedLures.length > 0 && (
          <Box component="section" sx={{ my: 4 }}>
            <Typography variant="h4" component="h2" gutterBottom>
              このルアーと比較されやすいエリアルアー
            </Typography>
            <Grid container spacing={3}>
              {relatedLures.map(({ lure: relLure, brandName: relBrandName }) => (
                <Grid key={relLure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                  <LureCard lure={toLureListItem(relLure, relBrandName)} brandName={relBrandName} layout="stacked" />
                </Grid>
              ))}
            </Grid>
          </Box>
        )}

        {/* Same Brand Lures Section */}
        {sameBrandLures && sameBrandLures.length > 0 && (
          <Box component="section" sx={{ my: 4 }}>
            <Box
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline',
                flexWrap: 'wrap',
                mb: 2,
                gap: 1,
              }}
            >
              <Typography variant="h4" component="h2">
                {brand.nameJa || brand.name}の他のエリアルアー
              </Typography>
              <AppLink href={`/brands/${brand.slug}/`} sx={{ fontWeight: 600, fontSize: '0.95rem' }}>
                「{brand.nameJa || brand.name}」の全モデルを見る →
              </AppLink>
            </Box>
            <Grid container spacing={3}>
              {sameBrandLures.slice(0, 3).map(({ lure: sameLure, brandName: sameBrandName }) => (
                <Grid key={sameLure.id} size={{ xs: 12, sm: 6, md: 4 }} sx={{ display: 'flex' }}>
                  <LureCard lure={toLureListItem(sameLure, sameBrandName)} brandName={sameBrandName} layout="stacked" />
                </Grid>
              ))}
            </Grid>
          </Box>
        )}

        {/* AI-editable custom content */}
        <Box component="main" sx={{ my: 4 }}>
          {children}
        </Box>
      </Box>
    </Container>
  );
};
