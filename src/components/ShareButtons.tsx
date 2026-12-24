'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { Box, Button, Snackbar, Alert, Typography } from '@mui/material';
import ShareIcon from '@mui/icons-material/Share';
import XIcon from '@mui/icons-material/X';
import ChatBubbleIcon from '@mui/icons-material/ChatBubble';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';

export interface ShareButtonsProps {
  title: string;
  url?: string;
  brandName?: string;
}

const emptySubscribe = () => () => {};
const getCanShareSnapshot = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
const getUrlSnapshot = () => (typeof window !== 'undefined' ? window.location.href : '');
const getFalseSnapshot = () => false;
const getEmptyStringSnapshot = () => '';

export const ShareButtons: React.FC<ShareButtonsProps> = ({ title, url, brandName }) => {
  const [copied, setCopied] = useState(false);

  const canShare = useSyncExternalStore(emptySubscribe, getCanShareSnapshot, getFalseSnapshot);
  const browserUrl = useSyncExternalStore(emptySubscribe, getUrlSnapshot, getEmptyStringSnapshot);

  const shareUrl = url || browserUrl;
  const shareText = brandName
    ? `${title}（${brandName}）| エリアトラウトルアー図鑑`
    : `${title} | エリアトラウトルアー図鑑`;

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareText,
          text: shareText,
          url: shareUrl,
        });
      } catch {
        // ユーザーが共有をキャンセルした場合などは何もしない
      }
    }
  };

  const handleCopyUrl = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = shareUrl;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopied(true);
    } catch {
      // コピー失敗時は何もしない
    }
  };

  const xShareUrl = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
  const lineShareUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}`;

  return (
    <Box sx={{ my: 2 }}>
      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1, fontWeight: 600 }}>
        このルアーをシェア
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        {canShare && (
          <Button
            variant="contained"
            color="primary"
            size="small"
            startIcon={<ShareIcon />}
            onClick={handleNativeShare}
            sx={{ fontWeight: 600 }}
          >
            シェア
          </Button>
        )}
        <Button
          variant="outlined"
          size="small"
          href={xShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          startIcon={<XIcon />}
          sx={{
            color: 'text.primary',
            borderColor: 'divider',
            fontWeight: 600,
            '&:hover': {
              borderColor: 'text.primary',
              bgcolor: 'action.hover',
            },
          }}
        >
          Xでポスト
        </Button>
        <Button
          variant="outlined"
          size="small"
          href={lineShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          startIcon={<ChatBubbleIcon />}
          sx={{
            color: '#06C755',
            borderColor: 'rgba(6, 199, 85, 0.5)',
            fontWeight: 600,
            '&:hover': {
              borderColor: '#06C755',
              bgcolor: 'rgba(6, 199, 85, 0.08)',
            },
          }}
        >
          LINEで送る
        </Button>
        <Button
          variant="outlined"
          size="small"
          onClick={handleCopyUrl}
          startIcon={copied ? <CheckIcon color="success" /> : <ContentCopyIcon />}
          sx={{
            color: 'text.secondary',
            borderColor: 'divider',
            fontWeight: 600,
            '&:hover': {
              borderColor: 'text.primary',
              bgcolor: 'action.hover',
            },
          }}
        >
          {copied ? 'コピー完了' : 'URLコピー'}
        </Button>
      </Box>
      <Snackbar
        open={copied}
        autoHideDuration={2500}
        onClose={() => setCopied(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="success" onClose={() => setCopied(false)} sx={{ width: '100%' }}>
          ページURLをクリップボードにコピーしました
        </Alert>
      </Snackbar>
    </Box>
  );
};
