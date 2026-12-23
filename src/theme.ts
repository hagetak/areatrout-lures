import { createTheme } from '@mui/material/styles';

// エリア（管理釣り場）のポンドの水色と、定番スプーンカラー（オレ金・蛍光オレンジ）をイメージした高視認性ライトテーマ
const theme = createTheme({
  typography: {
    fontFamily: [
      '"Noto Sans JP"',
      '"Hiragino Kaku Gothic ProN"',
      '"Yu Gothic"',
      'Roboto',
      '"Helvetica"',
      'Arial',
      'sans-serif',
    ].join(','),
    h1: {
      fontSize: '2.3rem',
      fontWeight: 800,
      letterSpacing: '-0.01em',
      '@media (max-width:600px)': {
        fontSize: '1.65rem',
      },
    },
    h2: {
      fontWeight: 700,
      fontSize: '1.65rem',
      '@media (max-width:600px)': {
        fontSize: '1.25rem',
      },
    },
    h3: {
      fontWeight: 700,
      fontSize: '1.4rem',
      '@media (max-width:600px)': {
        fontSize: '1.1rem',
      },
    },
    h4: {
      fontWeight: 700,
      fontSize: '1.35rem',
    },
    body1: {
      fontSize: '1rem',
      lineHeight: 1.7,
    },
    body2: {
      fontSize: '0.875rem',
      lineHeight: 1.6,
    },
    caption: {
      fontSize: '0.75rem',
    },
  },
  palette: {
    mode: 'light',
    primary: {
      main: '#1D4E89', // ポンドブルー（澄んだ管理釣り場の水面）
      light: '#3B6FB0',
      dark: '#14365F',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#D9480F', // 放流オレ金・蛍光オレンジのスプーンカラー
      light: '#F76707',
      dark: '#A93A0C',
      contrastText: '#FFFFFF',
    },
    info: {
      main: '#0E7490', // ストリームエリアのターコイズ
      light: '#0891B2',
      dark: '#155E75',
    },
    text: {
      primary: '#141B2D', // 高コントラストなネイビーチャコール
      secondary: '#475069', // 落ち着いたスレートブルー
      disabled: '#8590A6',
    },
    background: {
      default: '#F4F6FB',
      paper: '#FFFFFF',
    },
    divider: 'rgba(29, 78, 137, 0.13)',
  },
  spacing: 8,
  shape: {
    borderRadius: 10,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          textTransform: 'none',
          fontWeight: 600,
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: {
                boxShadow: '0 2px 6px rgba(29, 78, 137, 0.22)',
                '&:hover': {
                  backgroundColor: '#14365F',
                  boxShadow: '0 4px 10px rgba(29, 78, 137, 0.28)',
                },
              },
            },
            {
              props: { variant: 'contained', color: 'secondary' },
              style: {
                boxShadow: '0 2px 6px rgba(217, 72, 15, 0.2)',
                '&:hover': {
                  backgroundColor: '#A93A0C',
                },
              },
            },
            {
              props: { variant: 'outlined', color: 'primary' },
              style: {
                borderColor: 'rgba(29, 78, 137, 0.45)',
                color: '#1D4E89',
                '&:hover': {
                  borderColor: '#1D4E89',
                  backgroundColor: 'rgba(29, 78, 137, 0.06)',
                },
              },
            },
          ],
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          borderColor: 'rgba(29, 78, 137, 0.12)',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          border: '1px solid rgba(29, 78, 137, 0.12)',
          boxShadow: '0 2px 10px rgba(20, 27, 45, 0.05)',
        },
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: {
          backgroundColor: 'transparent',
          boxShadow: 'none',
          '&:before': {
            display: 'none',
          },
          '&.Mui-expanded': {
            margin: 'auto',
          },
        },
      },
    },
    MuiAccordionSummary: {
      styleOverrides: {
        root: {
          backgroundColor: 'transparent',
          minHeight: 44,
          paddingLeft: 0,
          paddingRight: 0,
          '&.Mui-expanded': {
            minHeight: 44,
          },
          '& .MuiAccordionSummary-content': {
            margin: '10px 0',
            '&.Mui-expanded': {
              margin: '10px 0',
            },
          },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: '#141B2D',
          color: '#F4F6FB',
          fontSize: '0.8rem',
        },
        arrow: {
          color: '#141B2D',
        },
      },
    },
    MuiLink: {
      defaultProps: {
        underline: 'hover',
      },
      styleOverrides: {
        root: {
          color: '#1D4E89',
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          backgroundColor: '#ECF1F8',
          '& .MuiTableCell-head': {
            fontWeight: 700,
            color: '#141B2D',
          },
        },
      },
    },
  },
});

export default theme;
