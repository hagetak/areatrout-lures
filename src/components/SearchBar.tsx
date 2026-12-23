'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Autocomplete,
  TextField,
  Box,
  Typography,
  Chip,
  Avatar,
  Paper,
  PaperProps,
  InputAdornment,
  CircularProgress,
  SxProps,
  Theme,
  useTheme,
  alpha,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import BusinessIcon from '@mui/icons-material/Business';
import PhishingIcon from '@mui/icons-material/Phishing';
import { SearchItem } from '@/lib/types';
import { searchItems } from '@/lib/search';
import { useSearchIndex } from '@/src/hooks/useSearchIndex';

export interface SearchBarProps {
  placeholder?: string;
  onSelect?: () => void;
  autoFocus?: boolean;
  fullWidth?: boolean;
  sx?: SxProps<Theme>;
}

export const SearchBar: React.FC<SearchBarProps> = React.memo(
  ({
    placeholder = 'ルアー名・メーカー・ウエイトを検索（例: ハイバースト, MIU, 1.6g）',
    onSelect,
    autoFocus = false,
    fullWidth = true,
    sx,
  }) => {
    const router = useRouter();
    const theme = useTheme();
    const { items, status, load } = useSearchIndex();

    const [rawInput, setRawInput] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [isPending, setIsPending] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
      if (autoFocus) {
        load();
      }
    }, [autoFocus, load]);

    useEffect(() => {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        setDebouncedQuery('');
        setIsPending(false);
        setIsOpen(false);
        return;
      }

      setIsPending(true);
      const timer = setTimeout(() => {
        setDebouncedQuery(rawInput);
        setIsPending(false);
        if (isFocused) {
          setIsOpen(true);
        }
      }, 250);

      return () => clearTimeout(timer);
    }, [rawInput, isFocused]);

    const options = useMemo(() => {
      if (!debouncedQuery.trim() || items.length === 0) {
        return [];
      }
      return searchItems(items, debouncedQuery, 5);
    }, [items, debouncedQuery]);

    const handleSelect = (item: SearchItem | null) => {
      if (!item) return;
      setRawInput('');
      setDebouncedQuery('');
      setIsOpen(false);
      if (onSelect) {
        onSelect();
      }
      router.push(item.url);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        if (options.length > 0) {
          e.preventDefault();
          handleSelect(options[0]);
        }
      } else if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    return (
      <Box sx={{ width: fullWidth ? '100%' : 'auto', ...sx }}>
        <Autocomplete<SearchItem, false, false, true>
          freeSolo
          disableClearable={false}
          loading={status === 'loading'}
          loadingText="読み込み中…"
          open={isOpen && isFocused && debouncedQuery.trim().length > 0}
          onOpen={() => {
            if (debouncedQuery.trim().length > 0) {
              setIsOpen(true);
            }
          }}
          onClose={() => setIsOpen(false)}
          options={options}
          getOptionLabel={(option) =>
            typeof option === 'string'
              ? option
              : `${option.title} ${option.titleJa || ''}`
          }
          isOptionEqualToValue={(option, value) =>
            typeof value !== 'string' && option.id === value.id
          }
          filterOptions={(x) => x}
          onChange={(_, value) => {
            if (value && typeof value !== 'string') {
              handleSelect(value);
            }
          }}
          inputValue={rawInput}
          onInputChange={(_, newInputValue) => {
            setRawInput(newInputValue);
          }}
          slots={{
            paper: ({ children, ...paperProps }: PaperProps) => (
              <Paper
                {...paperProps}
                elevation={6}
                sx={{
                  mt: 1,
                  bgcolor: 'background.paper',
                  border: `1px solid ${theme.palette.divider}`,
                  borderRadius: 2,
                  boxShadow: '0 10px 28px rgba(18, 40, 72, 0.14)',
                  overflow: 'hidden',
                  '& .MuiAutocomplete-listbox': {
                    py: 0.5,
                  },
                }}
              >
                {children}
                {options.length > 0 && (
                  <Box
                    sx={{
                      px: 2,
                      py: 0.75,
                      borderTop: `1px solid ${theme.palette.divider}`,
                      bgcolor: '#F4F6FB',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                      サジェスト上位 {options.length} 件
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: '0.65rem' }}>
                      ↑↓で選択 / Enterで移動
                    </Typography>
                  </Box>
                )}
              </Paper>
            ),
          }}
          noOptionsText={
            <Typography variant="body2" sx={{ py: 1, color: 'text.secondary', textAlign: 'center' }}>
              「{debouncedQuery}」に一致するルアー・メーカーは見つかりませんでした
            </Typography>
          }
          renderOption={({ key: _optionKey, ...props }, option) => {
            const isBrand = option.type === 'brand';
            const title = option.titleJa || option.title;
            const subTitleName = option.titleJa && option.titleJa !== option.title ? option.title : '';

            return (
              <Box
                component="li"
                key={option.id}
                {...props}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  py: 1,
                  px: 1.5,
                  transition: 'background-color 0.15s ease',
                  '&:hover, &.Mui-focused': {
                    bgcolor: `${alpha(theme.palette.primary.main, 0.08)} !important`,
                  },
                }}
              >
                {option.image ? (
                  <Avatar
                    src={option.image}
                    alt={title}
                    variant="rounded"
                    sx={{
                      width: 34,
                      height: 34,
                      mr: 1.5,
                      bgcolor: '#F4F6FB',
                      border: `1px solid ${theme.palette.divider}`,
                      p: 0.25,
                      '& img': { objectFit: 'contain' },
                    }}
                  />
                ) : (
                  <Avatar
                    variant="rounded"
                    sx={{
                      width: 34,
                      height: 34,
                      mr: 1.5,
                      bgcolor: isBrand
                        ? alpha(theme.palette.secondary.main, 0.14)
                        : alpha(theme.palette.primary.main, 0.12),
                      color: isBrand ? theme.palette.secondary.main : theme.palette.primary.main,
                    }}
                  >
                    {isBrand ? <BusinessIcon fontSize="small" /> : <PhishingIcon fontSize="small" />}
                  </Avatar>
                )}

                <Box sx={{ flex: 1, minWidth: 0, mr: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 0.5 }}>
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 600,
                        color: 'text.primary',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {title}
                    </Typography>
                    {subTitleName && (
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        ({subTitleName})
                      </Typography>
                    )}
                  </Box>
                  {option.subtitle && (
                    <Typography
                      variant="caption"
                      sx={{
                        color: 'text.secondary',
                        display: 'block',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontSize: '0.72rem',
                      }}
                    >
                      {option.subtitle}
                    </Typography>
                  )}
                </Box>

                <Chip
                  label={isBrand ? 'メーカー' : 'ルアー'}
                  size="small"
                  sx={{
                    height: 20,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    bgcolor: isBrand
                      ? alpha(theme.palette.secondary.main, 0.12)
                      : alpha(theme.palette.primary.main, 0.12),
                    color: isBrand ? theme.palette.secondary.dark : theme.palette.primary.dark,
                  }}
                />
              </Box>
            );
          }}
          renderInput={(params) => (
            <TextField
              {...params}
              size="small"
              placeholder={placeholder}
              autoFocus={autoFocus}
              onFocus={() => {
                setIsFocused(true);
                load();
                if (debouncedQuery.trim().length > 0) {
                  setIsOpen(true);
                }
              }}
              onBlur={() => {
                setTimeout(() => {
                  setIsFocused(false);
                }, 200);
              }}
              onKeyDown={handleKeyDown}
              slotProps={{
                ...params.slotProps,
                input: {
                  ...params.slotProps.input,
                  startAdornment: (
                    <InputAdornment position="start" sx={{ ml: 0.5, mr: 0.5 }}>
                      <SearchIcon sx={{ color: 'text.secondary', fontSize: '1.2rem' }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <>
                      {isPending || status === 'loading' ? (
                        <CircularProgress color="inherit" size={16} sx={{ mr: 1, opacity: 0.6 }} />
                      ) : null}
                      {params.slotProps.input.endAdornment}
                    </>
                  ),
                },
              }}
              sx={{
                '& .MuiOutlinedInput-root': {
                  borderRadius: '24px',
                  bgcolor: '#F4F6FB',
                  fontSize: '0.875rem',
                  transition: 'all 0.2s ease',
                  pr: 1,
                  '& fieldset': {
                    borderColor: 'rgba(29, 78, 137, 0.18)',
                  },
                  '&:hover': {
                    bgcolor: '#ECF1F8',
                    '& fieldset': {
                      borderColor: 'rgba(29, 78, 137, 0.35)',
                    },
                  },
                  '&.Mui-focused': {
                    bgcolor: '#FFFFFF',
                    boxShadow: `0 0 0 2px ${alpha(theme.palette.primary.main, 0.2)}`,
                    '& fieldset': {
                      borderColor: theme.palette.primary.main,
                      borderWidth: '1.5px',
                    },
                  },
                },
                '& .MuiInputBase-input': {
                  py: '7px',
                },
              }}
            />
          )}
        />
      </Box>
    );
  }
);

SearchBar.displayName = 'SearchBar';
