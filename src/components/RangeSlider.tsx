'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Box, Typography, Slider } from '@mui/material';

export interface RangeSliderProps {
  title: string;
  value: { begin: number; end: number };
  min: number;
  max: number;
  step?: number;
  onChange: (_: Event, newValue: number | number[]) => void;
  unit?: string;
}

export const RangeSlider: React.FC<RangeSliderProps> = React.memo(
  ({ title, value, min, max, step = 1, onChange, unit = 'mm' }) => {
    const [localValue, setLocalValue] = useState<[number, number]>([value.begin, value.end]);
    const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
    const isDraggingRef = useRef(false);

    useEffect(() => {
      if (!isDraggingRef.current) {
        setLocalValue([value.begin, value.end]);
      }
    }, [value.begin, value.end]);

    useEffect(() => {
      return () => {
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
      };
    }, []);

    const handleChange = useCallback(
      (event: Event, newValue: number | number[]) => {
        if (Array.isArray(newValue)) {
          isDraggingRef.current = true;
          setLocalValue([newValue[0], newValue[1]]);

          if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
          }
          debounceTimerRef.current = setTimeout(() => {
            onChange(event, newValue);
          }, 120);
        }
      },
      [onChange]
    );

    const handleChangeCommitted = useCallback(
      (event: React.SyntheticEvent | Event, newValue: number | number[]) => {
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        isDraggingRef.current = false;
        if (Array.isArray(newValue)) {
          setLocalValue([newValue[0], newValue[1]]);
          onChange(event as Event, newValue);
        }
      },
      [onChange]
    );

    const formatNumber = (val: number) => (Number.isInteger(step) ? String(val) : val.toFixed(1));

    return (
      <Box sx={{ mb: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
          {title}
        </Typography>
        <Slider
          value={localValue}
          onChange={handleChange}
          onChangeCommitted={handleChangeCommitted}
          valueLabelDisplay="auto"
          valueLabelFormat={(val) => `${formatNumber(val)} ${unit}`}
          min={min}
          max={max}
          step={step}
          sx={{ mx: 1, width: '94%' }}
        />
        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
          <Typography variant="body2" color="text.secondary">
            {formatNumber(localValue[0])} {unit}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {formatNumber(localValue[1])} {unit}
          </Typography>
        </Box>
      </Box>
    );
  }
);

RangeSlider.displayName = 'RangeSlider';
