'use client';

import React, { useState } from 'react';
import {
  IconButton,
  Button,
  ButtonGroup,
  Tooltip,
  Box,
  Typography,
  Menu,
  MenuItem,
  Checkbox,
  ListItemIcon,
  ListItemText,
  Divider,
} from '@mui/material';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import CheckIcon from '@mui/icons-material/Check';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown';
import { useLureBoxes } from '@/src/hooks/useLureBoxes';

interface AddToBoxButtonProps {
  slug: string;
  lureName?: string;
  variant?: 'icon' | 'button' | 'compact-button';
  size?: 'small' | 'medium';
}

export const AddToBoxButton: React.FC<AddToBoxButtonProps> = ({
  slug,
  lureName,
  variant = 'icon',
  size = 'medium',
}) => {
  const {
    boxes,
    activeBox,
    isLureInBox,
    toggleLureInBox,
  } = useLureBoxes();

  const inActiveBox = isLureInBox(slug);
  const inAnyBox = boxes.some(b => b.slugs.includes(slug));

  const [menuAnchorEl, setMenuAnchorEl] = useState<null | HTMLElement>(null);
  const isMenuOpen = Boolean(menuAnchorEl);

  const handleOpenMenu = (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuAnchorEl(e.currentTarget);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
  };

  const handleQuickToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleLureInBox(slug);
  };

  const handleBoxToggleInMenu = (boxId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleLureInBox(slug, boxId);
  };

  const targetName = lureName ? `「${lureName}」を` : '';
  const label = inActiveBox
    ? `${targetName}「${activeBox.name}」から外す`
    : `${targetName}「${activeBox.name}」に追加`;

  const boxSelectMenu = (
    <Menu
      anchorEl={menuAnchorEl}
      open={isMenuOpen}
      onClose={handleCloseMenu}
      onClick={(e) => e.stopPropagation()}
      slotProps={{
        paper: {
          sx: {
            minWidth: 220,
            borderRadius: 2,
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            py: 0.5,
          },
        },
      }}
    >
      <Box sx={{ px: 2, py: 1 }}>
        <Typography variant="caption" sx={{ fontWeight: 800, color: 'text.secondary', display: 'block' }}>
          保存先ボックスを選択
        </Typography>
        {lureName && (
          <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
            {lureName}
          </Typography>
        )}
      </Box>
      <Divider sx={{ my: 0.5 }} />

      {boxes.map((b) => {
        const isChecked = b.slugs.includes(slug);
        const isCurrentActive = b.id === activeBox.id;
        return (
          <MenuItem
            key={b.id}
            onClick={(e) => handleBoxToggleInMenu(b.id, e)}
            sx={{ py: 1, px: 1.5 }}
          >
            <ListItemIcon sx={{ minWidth: 36 }}>
              <Checkbox
                edge="start"
                checked={isChecked}
                tabIndex={-1}
                disableRipple
                size="small"
              />
            </ListItemIcon>
            <ListItemText
              primary={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: isChecked ? 700 : 500 }}>
                    {b.name}
                  </Typography>
                  {isCurrentActive && (
                    <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 700 }}>
                      (編集中)
                    </Typography>
                  )}
                </Box>
              }
              secondary={`${b.slugs.length} 本登録中`}
            />
          </MenuItem>
        );
      })}
    </Menu>
  );

  if (variant === 'icon') {
    return (
      <Box sx={{ display: 'inline-flex', alignItems: 'center' }}>
        <Tooltip title={label} arrow>
          <IconButton
            size={size}
            onClick={handleQuickToggle}
            aria-label={label}
            sx={{
              color: inAnyBox ? 'primary.main' : 'text.secondary',
              bgcolor: inAnyBox ? 'rgba(29, 78, 137, 0.08)' : 'transparent',
              border: inAnyBox ? '1px solid' : '1px solid transparent',
              borderColor: inAnyBox ? 'primary.light' : 'transparent',
              transition: 'all 0.15s ease',
              '&:hover': {
                bgcolor: inAnyBox ? 'rgba(29, 78, 137, 0.16)' : 'rgba(0, 0, 0, 0.04)',
                transform: 'scale(1.08)',
              },
            }}
          >
            {inAnyBox ? (
              <Inventory2Icon fontSize={size === 'small' ? 'small' : 'medium'} />
            ) : (
              <Inventory2OutlinedIcon fontSize={size === 'small' ? 'small' : 'medium'} />
            )}
          </IconButton>
        </Tooltip>

        {boxes.length > 1 && (
          <Tooltip title="保存先ボックスを選択" arrow>
            <IconButton
              size="small"
              onClick={handleOpenMenu}
              aria-label="保存先ボックスを選択"
              sx={{
                p: 0.25,
                ml: -0.5,
                color: 'text.secondary',
                '&:hover': { color: 'primary.main' },
              }}
            >
              <ArrowDropDownIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {boxSelectMenu}
      </Box>
    );
  }

  if (variant === 'compact-button') {
    return (
      <Box sx={{ display: 'inline-flex' }}>
        <ButtonGroup size={size} variant={inAnyBox ? 'contained' : 'outlined'} color="primary" sx={{ borderRadius: 2 }}>
          <Button
            onClick={handleQuickToggle}
            startIcon={
              inActiveBox ? (
                <CheckIcon fontSize="small" />
              ) : (
                <Inventory2OutlinedIcon fontSize="small" />
              )
            }
            sx={{
              textTransform: 'none',
              fontWeight: 600,
              fontSize: '0.8125rem',
              px: 1.5,
              py: 0.5,
              whiteSpace: 'nowrap',
            }}
          >
            {inActiveBox ? 'ボックス内' : 'ボックスに追加'}
          </Button>
          {boxes.length > 1 && (
            <Button
              size="small"
              onClick={handleOpenMenu}
              aria-label="保存先ボックスを選択"
              sx={{ px: 0.5 }}
            >
              <ArrowDropDownIcon fontSize="small" />
            </Button>
          )}
        </ButtonGroup>
        {boxSelectMenu}
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'inline-flex' }}>
      <ButtonGroup
        size={size}
        variant={inAnyBox ? 'contained' : 'outlined'}
        color="primary"
        sx={{ borderRadius: 2 }}
      >
        <Button
          onClick={handleQuickToggle}
          startIcon={
            inActiveBox ? (
              <Inventory2Icon />
            ) : (
              <Inventory2OutlinedIcon />
            )
          }
          sx={{
            textTransform: 'none',
            fontWeight: 700,
            px: 2,
            py: 0.75,
          }}
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.2 }}>
            <Typography variant="body2" component="span" sx={{ fontWeight: 700 }}>
              {inActiveBox ? `ボックスに追加済み` : inAnyBox ? `他ボックスに追加済み` : `ルアーボックスに追加`}
            </Typography>
            <Typography variant="caption" component="span" sx={{ opacity: 0.85, fontSize: '0.7rem' }}>
              {inActiveBox ? `タップで外す（${activeBox.name}）` : `編成先: ${activeBox.name}`}
            </Typography>
          </Box>
        </Button>
        {boxes.length > 1 && (
          <Button
            onClick={handleOpenMenu}
            aria-label="保存先ボックスを選択"
            sx={{ px: 1 }}
          >
            <ArrowDropDownIcon />
          </Button>
        )}
      </ButtonGroup>
      {boxSelectMenu}
    </Box>
  );
};
