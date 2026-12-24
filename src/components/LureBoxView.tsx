'use client';

import React, { useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Button,
  IconButton,
  Card,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  Snackbar,
  LinearProgress,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import ShareIcon from '@mui/icons-material/Share';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useLureBoxes } from '@/src/hooks/useLureBoxes';
import {
  analyzeBox,
  decodeSharedBox,
  buildBoxShareUrl,
  BOX_SITUATION_TAGS,
  type SharedBoxData,
} from '@/lib/box';
import type { BrandListItem, LureListItem } from '@/lib/listData';
import { AppLink } from './AppLink';
import { LureVisual } from './LureVisual';
import { AddToBoxButton } from './AddToBoxButton';
import { SITE_NAME } from '@/lib/utils';
import { EXTERNAL_LINK_REL } from '@/lib/affiliate';

interface LureBoxViewProps {
  allLures: LureListItem[];
  allBrands: BrandListItem[];
}

export const LureBoxView: React.FC<LureBoxViewProps> = ({
  allLures,
  allBrands,
}) => {
  const searchParams = useSearchParams();
  const shareParam = searchParams.get('share');

  const {
    boxes,
    activeBox,
    activeBoxId,
    setActiveBoxId,
    createBox,
    deleteBox,
    removeLureFromBox,
    importSharedBox,
    setBoxTag,
  } = useLureBoxes();

  const sharedData: SharedBoxData | null = useMemo(() => {
    if (!shareParam) return null;
    return decodeSharedBox(shareParam);
  }, [shareParam]);

  const [sharedBannerDismissed, setSharedBannerDismissed] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newBoxName, setNewBoxName] = useState('');
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const lureMap = useMemo(() => {
    const map = new Map<string, LureListItem>();
    for (const l of allLures) map.set(l.slug, l);
    return map;
  }, [allLures]);

  const brandMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of allBrands) map.set(b.id, b.name);
    return map;
  }, [allBrands]);

  const currentBoxLures = useMemo(() => {
    return activeBox.slugs
      .map((slug) => lureMap.get(slug))
      .filter((l): l is LureListItem => Boolean(l));
  }, [activeBox.slugs, lureMap]);

  const analysis = useMemo(() => {
    return analyzeBox(currentBoxLures, allLures, activeBox.tag);
  }, [currentBoxLures, allLures, activeBox.tag]);

  const { distribution, recommendations } = analysis;

  const shareUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return buildBoxShareUrl(origin, {
      name: activeBox.name,
      slugs: activeBox.slugs,
      items: activeBox.items,
      tag: activeBox.tag,
    });
  }, [activeBox.name, activeBox.slugs, activeBox.items, activeBox.tag]);

  const [isAccordionExpanded, setIsAccordionExpanded] = useState(true);

  const handleCreateBox = () => {
    if (!newBoxName.trim()) return;
    const created = createBox(newBoxName.trim());
    setActiveBoxId(created.id);
    setNewBoxName('');
    setIsCreateOpen(false);
    setSnackbarMessage(`ボックス「${created.name}」を作成しました`);
  };

  const handleDeleteBox = () => {
    const deletedName = activeBox.name;
    deleteBox(activeBox.id);
    setIsDeleteConfirmOpen(false);
    setSnackbarMessage(`ボックス「${deletedName}」を削除しました`);
  };

  const handleImportShared = () => {
    if (!sharedData) return;
    const imported = importSharedBox(sharedData);
    setActiveBoxId(imported.id);
    setSharedBannerDismissed(true);
    setSnackbarMessage(`共有ボックス「${imported.name}」をインポートしました`);
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setSnackbarMessage('共有用URLをクリップボードにコピーしました！');
    } catch {
      setSnackbarMessage('URLのコピーに失敗しました。');
    }
  };

  const twitterShareUrl = useMemo(() => {
    if (!shareUrl) return '';
    const text = `私のエリアトラウトルアーボックス「${activeBox.name}」（${currentBoxLures.length}本）\nルアー種別・スプーン重量分布と偏り分析をチェック！ #${SITE_NAME} #エリアトラウト`;
    return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`;
  }, [shareUrl, activeBox.name, currentBoxLures.length]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {sharedData && !sharedBannerDismissed && (
        <Alert
          severity="info"
          icon={<ShareIcon />}
          action={
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button color="inherit" size="small" variant="outlined" onClick={handleImportShared}>
                マイボックスに追加
              </Button>
              <Button color="inherit" size="small" onClick={() => setSharedBannerDismissed(true)}>
                閉じる
              </Button>
            </Box>
          }
          sx={{ borderRadius: 2 }}
        >
          共有されたルアーボックス「{sharedData.name}」を受信しました
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Inventory2Icon color="primary" />
            <Typography variant="h6" sx={{ fontWeight: 800 }}>編成ボックス</Typography>
          </Box>
          <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setIsCreateOpen(true)}>
            新規ボックス
          </Button>
        </Box>

        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {boxes.map((b) => (
            <Chip
              key={b.id}
              label={`${b.name} (${b.slugs.length})`}
              color={b.id === activeBoxId ? 'primary' : 'default'}
              variant={b.id === activeBoxId ? 'filled' : 'outlined'}
              onClick={() => setActiveBoxId(b.id)}
              sx={{ cursor: 'pointer', borderRadius: 2 }}
            />
          ))}
        </Box>

        <Box sx={{ mt: 3, pt: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{activeBox.name}</Typography>
          <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => setIsDeleteConfirmOpen(true)}>
            削除
          </Button>
        </Box>

        <Box sx={{ mt: 2 }}>
          <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary', display: 'block', mb: 1 }}>
            目的・シチュエーション設定:
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Chip
              label="指定なし"
              size="small"
              variant={!activeBox.tag ? 'filled' : 'outlined'}
              onClick={() => setBoxTag(undefined)}
            />
            {BOX_SITUATION_TAGS.map((stag) => (
              <Chip
                key={stag.id}
                label={stag.label}
                size="small"
                variant={activeBox.tag === stag.id ? 'filled' : 'outlined'}
                color={activeBox.tag === stag.id ? 'primary' : 'default'}
                onClick={() => setBoxTag(stag.id)}
              />
            ))}
          </Box>
        </Box>
      </Paper>

      <Accordion expanded={isAccordionExpanded} onChange={(_, exp) => setIsAccordionExpanded(exp)} variant="outlined" sx={{ borderRadius: 2.5 }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ bgcolor: 'action.hover' }}>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>ボックスの中身（{currentBoxLures.length} 本）</Typography>
        </AccordionSummary>
        <AccordionDetails>
          {currentBoxLures.length === 0 ? (
            <Box sx={{ py: 4, textAlign: 'center' }}>
              <Typography color="text.secondary">ボックスはまだ空です。ルアー一覧から追加してください。</Typography>
            </Box>
          ) : (
            <Grid container spacing={2}>
              {currentBoxLures.map((lure) => (
                <Grid key={lure.id} size={{ xs: 12, sm: 6, md: 4 }}>
                  <Card variant="outlined" sx={{ p: 2, borderRadius: 2.5 }}>
                    <Box sx={{ display: 'flex', gap: 2 }}>
                      <Box sx={{ width: 64, height: 64, flexShrink: 0 }}>
                        <LureVisual lure={lure} variant="card" />
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="caption" color="text.secondary">{brandMap.get(lure.brandId)}</Typography>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800 }} noWrap>
                          <AppLink href={`/lures/${lure.slug}/`}>{lure.nameJa || lure.name}</AppLink>
                        </Typography>
                        <IconButton size="small" color="error" onClick={() => removeLureFromBox(lure.slug)} sx={{ mt: 1 }}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </Box>
                  </Card>
                </Grid>
              ))}
            </Grid>
          )}
        </AccordionDetails>
      </Accordion>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
        <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>📊 ルアー種別・スプーン重量分布</Typography>
        <Grid container spacing={4}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 700 }}>ルアー種別の比率（計 {distribution.total} 本）</Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="caption">スプーン</Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.category.spoon}本 ({distribution.categoryPercentages.spoon}%)</Typography>
                </Box>
                <LinearProgress variant="determinate" value={distribution.categoryPercentages.spoon} sx={{ height: 8, borderRadius: 4 }} />
              </Box>
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="caption">クランク</Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.category.crank}本 ({distribution.categoryPercentages.crank}%)</Typography>
                </Box>
                <LinearProgress variant="determinate" value={distribution.categoryPercentages.crank} sx={{ height: 8, borderRadius: 4 }} />
              </Box>
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="caption">ミノー</Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.category.minnow}本 ({distribution.categoryPercentages.minnow}%)</Typography>
                </Box>
                <LinearProgress variant="determinate" value={distribution.categoryPercentages.minnow} sx={{ height: 8, borderRadius: 4 }} />
              </Box>
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="caption">バイブレーション</Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.category.vibration}本 ({distribution.categoryPercentages.vibration}%)</Typography>
                </Box>
                <LinearProgress variant="determinate" value={distribution.categoryPercentages.vibration} sx={{ height: 8, borderRadius: 4 }} />
              </Box>
              <Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="caption">ボトムプラグ</Typography>
                  <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.category.bottom}本 ({distribution.categoryPercentages.bottom}%)</Typography>
                </Box>
                <LinearProgress variant="determinate" value={distribution.categoryPercentages.bottom} sx={{ height: 8, borderRadius: 4 }} />
              </Box>
              {distribution.category.other > 0 && (
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="caption">その他</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.category.other}本 ({distribution.categoryPercentages.other}%)</Typography>
                  </Box>
                  <LinearProgress variant="determinate" value={distribution.categoryPercentages.other} sx={{ height: 8, borderRadius: 4 }} />
                </Box>
              )}
            </Box>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 700 }}>スプーン重量帯の比率（計 {distribution.spoonTotal} 本）</Typography>
            {distribution.spoonTotal === 0 ? (
              <Box sx={{ py: 3, textAlign: 'center', bgcolor: 'action.hover', borderRadius: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  ボックスにスプーンが含まれていません
                </Typography>
              </Box>
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="caption">マイクロ (〜1.0g)</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.spoonWeight.under1g}本 ({distribution.spoonWeightPercentages.under1g}%)</Typography>
                  </Box>
                  <LinearProgress variant="determinate" value={distribution.spoonWeightPercentages.under1g} sx={{ height: 8, borderRadius: 4 }} />
                </Box>
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="caption">スタンダード (1.0〜1.8g)</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.spoonWeight.standard}本 ({distribution.spoonWeightPercentages.standard}%)</Typography>
                  </Box>
                  <LinearProgress variant="determinate" value={distribution.spoonWeightPercentages.standard} sx={{ height: 8, borderRadius: 4 }} />
                </Box>
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="caption">ヘビー (1.8g〜)</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>{distribution.spoonWeight.over18g}本 ({distribution.spoonWeightPercentages.over18g}%)</Typography>
                  </Box>
                  <LinearProgress variant="determinate" value={distribution.spoonWeightPercentages.over18g} sx={{ height: 8, borderRadius: 4 }} />
                </Box>
              </Box>
            )}
          </Grid>
        </Grid>
      </Paper>

      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <LightbulbOutlinedIcon color="warning" />
          <Typography variant="h5" sx={{ fontWeight: 800 }}>不足補完提案</Typography>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {recommendations.map((rec) => (
            <Paper key={rec.id} variant="outlined" sx={{ p: 3, borderRadius: 2.5, bgcolor: rec.type === 'balanced' ? 'rgba(46, 125, 50, 0.04)' : 'background.paper' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1 }}>{rec.title}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{rec.description}</Typography>
              <Box sx={{ p: 2, bgcolor: 'action.hover', borderRadius: 2, mb: 2 }}>
                <Typography variant="caption" sx={{ fontWeight: 800, color: 'primary.main', display: 'block', mb: 0.5 }}>おすすめの理由</Typography>
                <Typography variant="body2">{rec.advice}</Typography>
              </Box>
              <Grid container spacing={2}>
                {rec.candidateLures.map((cand) => (
                  <Grid key={cand.id} size={{ xs: 12, sm: 4 }}>
                    <Card variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                        <Box sx={{ width: 48, height: 48, flexShrink: 0 }}>
                          <LureVisual lure={cand} variant="card" />
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>
                            <AppLink href={`/lures/${cand.slug}/`}>{cand.nameJa || cand.name}</AppLink>
                          </Typography>
                          <AddToBoxButton slug={cand.slug} variant="compact-button" size="small" />
                        </Box>
                      </Box>
                    </Card>
                  </Grid>
                ))}
              </Grid>
            </Paper>
          ))}
        </Box>
      </Box>

      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2.5 }}>
        <Typography variant="h6" sx={{ fontWeight: 800, mb: 2 }}>🔗 ボックスを共有する</Typography>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <TextField fullWidth size="small" value={shareUrl} slotProps={{ input: { readOnly: true } }} sx={{ flex: 1, minWidth: 200 }} />
          <Button variant="contained" startIcon={<ContentCopyIcon />} onClick={handleCopyShareUrl}>コピー</Button>
          <Button variant="outlined" component="a" href={twitterShareUrl} target="_blank" rel={EXTERNAL_LINK_REL}>Xでシェア</Button>
        </Box>
      </Paper>

      <Dialog open={isCreateOpen} onClose={() => setIsCreateOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>新しいボックスを作成</DialogTitle>
        <DialogContent>
          <TextField autoFocus margin="dense" label="ボックス名" fullWidth value={newBoxName} onChange={(e) => setNewBoxName(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsCreateOpen(false)}>キャンセル</Button>
          <Button onClick={handleCreateBox} variant="contained">作成</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={isDeleteConfirmOpen} onClose={() => setIsDeleteConfirmOpen(false)}>
        <DialogTitle>ボックスの削除</DialogTitle>
        <DialogContent>
          <Typography>ボックス「{activeBox.name}」を削除してもよろしいですか？</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setIsDeleteConfirmOpen(false)}>キャンセル</Button>
          <Button onClick={handleDeleteBox} color="error" variant="contained">削除</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(snackbarMessage)} autoHideDuration={3000} onClose={() => setSnackbarMessage(null)} message={snackbarMessage} />
    </Box>
  );
};
