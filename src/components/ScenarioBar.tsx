'use client';

import React from 'react';
import { Box, Chip, Typography } from '@mui/material';
import WbTwilightRoundedIcon from '@mui/icons-material/WbTwilightRounded';
import { SCENARIOS, findScenario } from '../../lib/scenarios';

interface ScenarioBarProps {
  activeScenario: string | null;
  onApply: (id: string | null) => void;
}

/**
 * 「シチュエーションから探す」。放流直後・スレた午後などの状況を選ぶと、
 * 種別・自重・泳層・得意な操作の絞り込みをまとめてセットする（もう一度押すと解除）。
 */
export const ScenarioBar: React.FC<ScenarioBarProps> = React.memo(({ activeScenario, onApply }) => {
  const active = findScenario(activeScenario);
  return (
    <Box
      component="section"
      aria-label="シチュエーションから探す"
      sx={{
        px: 2,
        py: 1.5,
        mb: 2,
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: active ? 'secondary.light' : 'divider',
        borderRadius: 2,
      }}
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mr: 0.5 }}>
          <WbTwilightRoundedIcon sx={{ fontSize: 16, color: 'secondary.main' }} />
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
            シチュエーションから探す
          </Typography>
        </Box>
        {SCENARIOS.map((s) => {
          const selected = s.id === activeScenario;
          return (
            <Chip
              key={s.id}
              label={s.label}
              size="small"
              clickable
              color={selected ? 'secondary' : 'default'}
              variant={selected ? 'filled' : 'outlined'}
              aria-pressed={selected}
              onClick={() => onApply(s.id)}
              sx={{ fontWeight: selected ? 700 : 500 }}
            />
          );
        })}
      </Box>
      {active && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, lineHeight: 1.6 }}>
          {active.description}（目安です。左の条件はいつでも変えられます。もう一度押すと解除）
        </Typography>
      )}
    </Box>
  );
});

ScenarioBar.displayName = 'ScenarioBar';
