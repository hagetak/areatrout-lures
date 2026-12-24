'use client';

import React from 'react';
import Link from 'next/link';
import { Box, Chip, Typography } from '@mui/material';
import WbTwilightRoundedIcon from '@mui/icons-material/WbTwilightRounded';
import { SCENARIOS, findScenario } from '../../lib/scenarios';

interface ScenarioBarProps {
  activeScenario?: string | null;
  onApply?: (id: string | null) => void;
  /** true のとき、チップをクリックするとそのシナリオの固定ページへ直接遷移する */
  asLinks?: boolean;
}

/**
 * 「シチュエーションから探す」。放流直後・スレた午後などの状況を選ぶと、
 * 種別・自重・泳層・得意な操作の絞り込みをまとめてセットする（もう一度押すと解除）。
 * 各チップは /scenarios/<id>/ への固定ページリンクにもなっている。
 */
export const ScenarioBar: React.FC<ScenarioBarProps> = React.memo(
  ({ activeScenario, onApply, asLinks = false }) => {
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
              <Link
                key={s.id}
                href={`/scenarios/${s.id}/`}
                style={{ textDecoration: 'none', display: 'inline-flex' }}
                onClick={(e) => {
                  if (onApply && !asLinks) {
                    e.preventDefault();
                    onApply(s.id);
                  }
                }}
              >
                <Chip
                  label={s.label}
                  size="small"
                  clickable
                  color={selected ? 'secondary' : 'default'}
                  variant={selected ? 'filled' : 'outlined'}
                  aria-pressed={selected}
                  sx={{ fontWeight: selected ? 700 : 500, cursor: 'pointer' }}
                />
              </Link>
            );
          })}
        </Box>
        {active && (
          <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
              {active.description}
              {onApply && !asLinks && '（目安です。左の条件はいつでも変えられます。もう一度押すと解除）'}
            </Typography>
            <Link
              href={`/scenarios/${active.id}/`}
              style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: '#1D4E89',
                textDecoration: 'underline',
                whiteSpace: 'nowrap',
              }}
            >
              「{active.label}」の専用ページを見る →
            </Link>
          </Box>
        )}
      </Box>
    );
  }
);

ScenarioBar.displayName = 'ScenarioBar';
