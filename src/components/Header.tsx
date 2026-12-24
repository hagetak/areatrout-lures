'use client';
import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Box,
  Container,
  useTheme,
  IconButton,
  Menu,
  MenuItem,
  Divider,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import Link from 'next/link';
import { SearchBar } from './SearchBar';
import { SITE_NAME } from '@/lib/utils';

const SiteLogo: React.FC = () => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.15 }}>
    <Box
      component="img"
      src="/art/icon/brand-mark.webp"
      alt=""
      aria-hidden="true"
      width={34}
      height={34}
      sx={{
        width: 34,
        height: 34,
        borderRadius: '9px',
        objectFit: 'cover',
        display: 'block',
        flexShrink: 0,
        boxShadow: '0 2px 6px rgba(14, 34, 64, 0.22)',
      }}
    />
    <Box sx={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
      <Typography
        variant="subtitle1"
        component="span"
        sx={{
          fontWeight: 800,
          color: '#1D4E89',
          letterSpacing: '-0.01em',
          fontSize: { xs: '0.98rem', sm: '1.1rem' },
        }}
      >
        {SITE_NAME}
      </Typography>
      <Typography
        variant="caption"
        component="span"
        sx={{
          color: 'text.secondary',
          fontSize: '0.68rem',
          letterSpacing: '0.02em',
          display: { xs: 'none', sm: 'block' },
        }}
      >
        今日の「当たりルアー」が見つかる比較図鑑
      </Typography>
    </Box>
  </Box>
);

export const Header: React.FC = () => {
  const theme = useTheme();
  const [anchorElNav, setAnchorElNav] = useState<null | HTMLElement>(null);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  const handleOpenNavMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorElNav(event.currentTarget);
  };

  const handleCloseNavMenu = () => {
    setAnchorElNav(null);
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'rgba(255, 255, 255, 0.94)',
        backdropFilter: 'blur(8px)',
        borderBottom: '1px solid',
        borderColor: 'divider',
        color: theme.palette.text.primary,
        py: 0.5,
      }}
    >
      <Container maxWidth="lg">
        {isMobileSearchOpen ? (
          <Toolbar disableGutters sx={{ display: { xs: 'flex', md: 'none' }, gap: 1 }}>
            <SearchBar
              autoFocus
              onSelect={() => setIsMobileSearchOpen(false)}
              sx={{ flex: 1 }}
            />
            <IconButton
              onClick={() => setIsMobileSearchOpen(false)}
              aria-label="検索を閉じる"
              sx={{ color: theme.palette.text.primary }}
            >
              <CloseIcon />
            </IconButton>
          </Toolbar>
        ) : (
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            {/* Logo */}
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <Link href="/" passHref style={{ textDecoration: 'none' }}>
                <SiteLogo />
              </Link>
            </Box>

            {/* Desktop Search Bar */}
            <Box
              sx={{
                display: { xs: 'none', md: 'block' },
                flex: 1,
                maxWidth: { md: 300, lg: 380 },
                mx: 3,
              }}
            >
              <SearchBar />
            </Box>

            {/* Desktop Navigation */}
            <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5, alignItems: 'center' }}>
              <Button component={Link} href="/" color="inherit" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                TOP
              </Button>
              <Button component={Link} href="/brands/" color="inherit" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                メーカー一覧
              </Button>
              <Button component={Link} href="/lures/" color="inherit" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                ルアー一覧
              </Button>
              <Button component={Link} href="/articles/" color="inherit" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                記事
              </Button>
              <Button component={Link} href="/box/" color="inherit" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                ルアーボックス
              </Button>
              <Button component={Link} href="/diagnosis/" color="inherit" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                釣行診断
              </Button>
            </Box>

            {/* Mobile Actions */}
            <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center', gap: 0.5 }}>
              <IconButton
                aria-label="検索を開く"
                onClick={() => setIsMobileSearchOpen(true)}
                sx={{ color: theme.palette.text.primary }}
              >
                <SearchIcon />
              </IconButton>
              <IconButton
                size="large"
                aria-label="ナビゲーションメニュー"
                aria-controls="menu-appbar"
                aria-haspopup="true"
                onClick={handleOpenNavMenu}
                color="inherit"
                sx={{ color: theme.palette.text.primary }}
              >
                <MenuIcon />
              </IconButton>
              <Menu
                id="menu-appbar"
                anchorEl={anchorElNav}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                keepMounted
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                open={Boolean(anchorElNav)}
                onClose={handleCloseNavMenu}
                sx={{
                  display: { xs: 'block', md: 'none' },
                  '& .MuiPaper-root': {
                    bgcolor: 'background.paper',
                    minWidth: 260,
                    pt: 1,
                  },
                }}
              >
                <Box sx={{ px: 2, pb: 1.5 }}>
                  <SearchBar
                    onSelect={handleCloseNavMenu}
                    placeholder="ルアー・メーカーを検索"
                  />
                </Box>
                <Divider sx={{ my: 0.5 }} />
                <MenuItem onClick={handleCloseNavMenu} component={Link} href="/">
                  <Typography sx={{ textAlign: 'center' }}>TOP</Typography>
                </MenuItem>
                <MenuItem onClick={handleCloseNavMenu} component={Link} href="/brands/">
                  <Typography sx={{ textAlign: 'center' }}>メーカー一覧</Typography>
                </MenuItem>
                <MenuItem onClick={handleCloseNavMenu} component={Link} href="/lures/">
                  <Typography sx={{ textAlign: 'center' }}>ルアー一覧</Typography>
                </MenuItem>
                <MenuItem onClick={handleCloseNavMenu} component={Link} href="/articles/">
                  <Typography sx={{ textAlign: 'center' }}>記事一覧（選び方・比較）</Typography>
                </MenuItem>
                <MenuItem onClick={handleCloseNavMenu} component={Link} href="/box/">
                  <Typography sx={{ textAlign: 'center' }}>ルアーボックス</Typography>
                </MenuItem>
                <MenuItem onClick={handleCloseNavMenu} component={Link} href="/diagnosis/">
                  <Typography sx={{ textAlign: 'center' }}>釣行診断</Typography>
                </MenuItem>
              </Menu>
            </Box>
          </Toolbar>
        )}
      </Container>
    </AppBar>
  );
};
