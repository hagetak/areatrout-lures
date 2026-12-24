'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  Box,
  Typography,
  Button,
  Paper,
  Card,
  CardContent,
  Chip,
  Stack,
  LinearProgress,
  Snackbar,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ReplayIcon from '@mui/icons-material/Replay';
import ShareIcon from '@mui/icons-material/Share';
import SearchIcon from '@mui/icons-material/Search';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import Link from 'next/link';
import type { BrandListItem, LureListItem } from '@/lib/listData';
import {
  DIAGNOSIS_SEASONS,
  DIAGNOSIS_ACTIVITIES,
  DIAGNOSIS_DEPTHS,
  DIAGNOSIS_LURE_TYPES,
  diagnoseTopLures,
  buildDiagnosisShareUrl,
  parseDiagnosisAnswersFromSearchParams,
  buildSearchHandoffUrl,
  isDiagnosisComplete,
  type DiagnosisAnswers,
  type DiagnosisSeason,
  type DiagnosisActivity,
  type DiagnosisDepth,
  type DiagnosisLureType,
  type DiagnosisResultItem,
} from '@/lib/diagnosis';
import { LureVisual } from './LureVisual';
import { AppLink } from './AppLink';
import {
  mapBuoyancyToJapanese,
  formatLengthRange,
  formatWeightRange,
  SITE_NAME,
} from '@/lib/utils';
import { AddToBoxButton } from './AddToBoxButton';

interface DiagnosisWizardProps {
  lures: LureListItem[];
  brands: BrandListItem[];
}

const RANK_BADGES = [
  { label: '本命の1本', color: '#B45309', bgcolor: '#FEF3C7', border: '#FCD34D' },
  { label: '対抗の1本', color: '#334155', bgcolor: '#F1F5F9', border: '#CBD5E1' },
  { label: '抑えの1本', color: '#78350F', bgcolor: '#FFEDD5', border: '#FDBA74' },
];

export const DiagnosisWizard: React.FC<DiagnosisWizardProps> = ({ lures, brands }) => {
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);

  const [answers, setAnswers] = useState<DiagnosisAnswers>(() => {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    return parseDiagnosisAnswersFromSearchParams(params);
  });

  const [currentStep, setCurrentStep] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    const params = new URLSearchParams(window.location.search);
    const parsed = parseDiagnosisAnswersFromSearchParams(params);
    if (isDiagnosisComplete(parsed)) return 5;
    if (parsed.season) return 2;
    if (parsed.activity) return 3;
    if (parsed.depth) return 4;
    return 1;
  });

  const [copiedSnackbar, setCopiedSnackbar] = useState(false);

  const updateUrlWithAnswers = useCallback((newAnswers: DiagnosisAnswers) => {
    if (typeof window === 'undefined') return;
    const url = buildDiagnosisShareUrl(newAnswers, window.location.pathname);
    window.history.replaceState(null, '', url);
  }, []);

  const handleSelectSeason = (season: DiagnosisSeason) => {
    const next = { ...answers, season };
    setAnswers(next);
    updateUrlWithAnswers(next);
    setCurrentStep(2);
  };

  const handleSelectActivity = (activity: DiagnosisActivity) => {
    const next = { ...answers, activity };
    setAnswers(next);
    updateUrlWithAnswers(next);
    setCurrentStep(3);
  };

  const handleSelectDepth = (depth: DiagnosisDepth) => {
    const next = { ...answers, depth };
    setAnswers(next);
    updateUrlWithAnswers(next);
    setCurrentStep(4);
  };

  const handleSelectLureType = (lureType: DiagnosisLureType) => {
    const next = { ...answers, lureType };
    setAnswers(next);
    updateUrlWithAnswers(next);
    setCurrentStep(5);
  };

  const handleReset = () => {
    const empty: DiagnosisAnswers = {};
    setAnswers(empty);
    updateUrlWithAnswers(empty);
    setCurrentStep(1);
  };

  const handleStepBack = () => {
    if (currentStep > 1) setCurrentStep((prev) => prev - 1);
  };

  const handleCopyShareUrl = async () => {
    if (typeof window === 'undefined') return;
    const fullUrl = `${window.location.origin}${buildDiagnosisShareUrl(answers, window.location.pathname)}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSnackbar(true);
    } catch (e) {
      console.error(e);
    }
  };

  const topResults = useMemo<DiagnosisResultItem[]>(() => {
    if (!isDiagnosisComplete(answers)) return [];
    return diagnoseTopLures(lures, answers, 3);
  }, [lures, answers]);

  const progressPercent = Math.min(100, Math.round(((currentStep - 1) / 4) * 100));

  const isCompleted = currentStep === 5 && isDiagnosisComplete(answers);

  return (
    <Box sx={{ width: '100%', my: { xs: 2, md: 4 } }}>
      {!isCompleted && (
        <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 4 }, borderRadius: 3 }}>
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="overline" sx={{ fontWeight: 700, color: 'primary.main' }}>
                質問 {currentStep} / 4
              </Typography>
              <Typography variant="caption" color="text.secondary">進捗 {progressPercent}%</Typography>
            </Box>
            <LinearProgress variant="determinate" value={progressPercent} sx={{ height: 8, borderRadius: 4 }} />
          </Box>

          {currentStep === 1 && (
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>今の「季節」はいつですか？</Typography>
              <Stack spacing={2} sx={{ mt: 3 }}>
                {DIAGNOSIS_SEASONS.map((opt) => (
                  <Card key={opt.value} variant="outlined" onClick={() => handleSelectSeason(opt.value)} sx={{ cursor: 'pointer', '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' } }}>
                    <CardContent>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{opt.label} <Chip label={opt.subLabel} size="small" sx={{ ml: 1 }} /></Typography>
                      <Typography variant="body2" color="text.secondary">{opt.description}</Typography>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            </Box>
          )}

          {currentStep === 2 && (
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>魚の「活性・状況」はどうですか？</Typography>
              <Stack spacing={2} sx={{ mt: 3 }}>
                {DIAGNOSIS_ACTIVITIES.map((opt) => (
                  <Card key={opt.value} variant="outlined" onClick={() => handleSelectActivity(opt.value)} sx={{ cursor: 'pointer', '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' } }}>
                    <CardContent>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{opt.label} <Chip label={opt.subLabel} size="small" sx={{ ml: 1 }} /></Typography>
                      <Typography variant="body2" color="text.secondary">{opt.description}</Typography>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            </Box>
          )}

          {currentStep === 3 && (
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>狙いたい「レンジ（水深）」は？</Typography>
              <Stack spacing={2} sx={{ mt: 3 }}>
                {DIAGNOSIS_DEPTHS.map((opt) => (
                  <Card key={opt.value} variant="outlined" onClick={() => handleSelectDepth(opt.value)} sx={{ cursor: 'pointer', '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' } }}>
                    <CardContent>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{opt.label} <Chip label={opt.subLabel} size="small" sx={{ ml: 1 }} /></Typography>
                      <Typography variant="body2" color="text.secondary">{opt.description}</Typography>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            </Box>
          )}

          {currentStep === 4 && (
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>好きな「釣りのスタイル」は？</Typography>
              <Stack spacing={2} sx={{ mt: 3 }}>
                {DIAGNOSIS_LURE_TYPES.map((opt) => (
                  <Card key={opt.value} variant="outlined" onClick={() => handleSelectLureType(opt.value)} sx={{ cursor: 'pointer', '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' } }}>
                    <CardContent>
                      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{opt.label} <Chip label={opt.subLabel} size="small" sx={{ ml: 1 }} /></Typography>
                      <Typography variant="body2" color="text.secondary">{opt.description}</Typography>
                    </CardContent>
                  </Card>
                ))}
              </Stack>
            </Box>
          )}

          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
            {currentStep > 1 ? <Button startIcon={<ArrowBackIcon />} onClick={handleStepBack}>戻る</Button> : <Box />}
            <Button startIcon={<ReplayIcon />} onClick={handleReset} size="small">最初から</Button>
          </Box>
        </Paper>
      )}

      {isCompleted && (
        <Box>
          <Paper elevation={0} sx={{ p: 4, borderRadius: 3, bgcolor: 'primary.dark', color: 'white', mb: 4 }}>
            <Typography variant="h4" sx={{ fontWeight: 800, mb: 2 }}>今日の「当たり」はこれ！</Typography>
            <Stack direction="row" spacing={1} sx={{ mb: 3 }}>
              <Button variant="contained" sx={{ bgcolor: 'white', color: 'primary.dark' }} startIcon={<ShareIcon />} onClick={handleCopyShareUrl}>結果をコピー</Button>
              <Button variant="outlined" sx={{ color: 'white', borderColor: 'white' }} component={Link} href={buildSearchHandoffUrl(answers)}>さらに絞り込む</Button>
              <Button sx={{ color: 'white' }} onClick={handleReset}>再診断</Button>
            </Stack>
          </Paper>

          <Stack spacing={3}>
            {topResults.map((result) => (
              <Card key={result.lure.id} variant="outlined" sx={{ p: 3, borderRadius: 3, borderColor: result.rank === 1 ? 'warning.main' : 'divider', borderWidth: result.rank === 1 ? 2 : 1 }}>
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
                  <Box sx={{ width: { xs: '100%', md: 200 }, height: 150, bgcolor: 'action.hover', borderRadius: 2 }}>
                    <LureVisual lure={result.lure} variant="card" />
                  </Box>
                  <Box sx={{ flex: 1 }}>
                    <Chip label={`第${result.rank}位｜${RANK_BADGES[result.rank-1]?.label}`} size="small" color={result.rank === 1 ? 'warning' : 'default'} sx={{ mb: 1, fontWeight: 700 }} />
                    <Typography variant="h5" sx={{ fontWeight: 800, mb: 1 }}>{result.lure.nameJa || result.lure.name}</Typography>
                    <Paper elevation={0} sx={{ p: 1.5, bgcolor: 'success.light', color: 'success.contrastText', mb: 2, borderRadius: 2 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>💡 {result.reason}</Typography>
                    </Paper>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                      <Chip label={mapBuoyancyToJapanese(result.lure.buoyancy)} size="small" />
                      <Chip label={formatLengthRange(result.lure.variations)} size="small" />
                      {result.matchedTraits.map(t => <Chip key={t} label={t} size="small" color="primary" />)}
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Button variant="contained" size="small" component={Link} href={`/lures/${result.lure.slug}/`}>詳細を見る</Button>
                      <AddToBoxButton slug={result.lure.slug} variant="compact-button" size="small" />
                    </Box>
                  </Box>
                </Box>
              </Card>
            ))}
          </Stack>
        </Box>
      )}

      <Snackbar open={copiedSnackbar} autoHideDuration={3000} onClose={() => setCopiedSnackbar(false)} message="URLをコピーしました" />
    </Box>
  );
};
