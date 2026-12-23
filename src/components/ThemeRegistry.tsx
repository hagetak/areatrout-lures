'use client';
import * as React from 'react';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v16-appRouter';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import GlobalStyles from '@mui/material/GlobalStyles';
import theme from '../theme';

const globalStyles = (
  <GlobalStyles
    styles={{
      body: {
        background:
          'linear-gradient(180deg, #E6EDF7 0%, #F2F5FA 260px, #F6F8FC 100%)',
        backgroundRepeat: 'no-repeat',
        backgroundAttachment: 'fixed',
        color: '#14231F',
      },
    }}
  />
);

export default function ThemeRegistry({ children }: { children: React.ReactNode }) {
  return (
    <AppRouterCacheProvider options={{ key: 'mui' }}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {globalStyles}
        {children}
      </ThemeProvider>
    </AppRouterCacheProvider>
  );
}
