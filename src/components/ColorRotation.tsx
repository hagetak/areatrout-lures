import React from 'react';
import { Box, Chip, Paper, Typography } from '@mui/material';
import type { LureColor } from '../../lib/types';
import { COLOR_ROTATION_NOTE, groupColorsByRotation } from '../../lib/colors';
import { getColorDotHex } from '../../lib/labels';
import { mapColorTypeToJapanese } from '../../lib/utils';

interface ColorRotationProps {
  colors: readonly LureColor[];
}

/** 詳細ページのカラー一覧。系統ごとに、ローテーションの目安の順で並べる */
export function ColorRotation({ colors }: ColorRotationProps) {
  const groups = groupColorsByRotation(colors);
  if (groups.length === 0) return null;

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        系統ごとに、ローテーションでよく使われる順に並べています。{COLOR_ROTATION_NOTE}
      </Typography>
      <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 2.5 }}>
        {groups.map((group, index) => (
          <Box component="li" key={group.colorType}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
              <Box
                aria-hidden
                sx={{
                  width: 14,
                  height: 14,
                  borderRadius: '50%',
                  bgcolor: getColorDotHex(group.colorType),
                  border: '1px solid',
                  borderColor: 'divider',
                  flexShrink: 0,
                }}
              />
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                {index + 1}. {mapColorTypeToJapanese(group.colorType)}
                <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                  {group.colors.length}色
                </Typography>
              </Typography>
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              {group.hint}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {group.colors.map((c) => (
                <Chip
                  key={`${c.code || ''}-${c.name}`}
                  label={`${c.code ? `[${c.code}] ` : ''}${c.name}`}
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
          </Box>
        ))}
      </Box>
    </Paper>
  );
}
