import React from 'react';
import { Box, Chip, Paper, Typography } from '@mui/material';
import { OWNER_FAVORITE_LABEL, OWNER_OWNED_LABEL, type OwnerBadges as OwnerBadgesData } from '../../lib/owner';

/** 管理人所持・御用達のバッジ。AI が付けるタグとは色を分けて、別枠で出す */
export function OwnerBadges({ owner, size = 'small' }: { owner?: OwnerBadgesData; size?: 'small' | 'medium' }) {
  if (!owner?.owned && !owner?.favorite) return null;
  const sx = { bgcolor: '#1F2937', color: '#FFFFFF', fontWeight: 700, fontSize: size === 'small' ? '0.74rem' : '0.82rem' };
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }} aria-label="管理人のタグ">
      {owner.favorite && <Chip label={OWNER_FAVORITE_LABEL} size={size} sx={sx} />}
      {owner.owned && <Chip label={OWNER_OWNED_LABEL} size={size} sx={sx} />}
    </Box>
  );
}

/** 詳細ページの「管理人のひとこと」 */
export function OwnerComment({ comment }: { comment?: string }) {
  if (!comment) return null;
  return (
    <Paper variant="outlined" sx={{ p: 2, mt: 2, borderRadius: 2, borderColor: '#1F2937' }}>
      <Typography variant="subtitle2" component="p" sx={{ fontWeight: 700, mb: 0.5 }}>
        管理人のひとこと
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
        {comment}
      </Typography>
    </Paper>
  );
}
