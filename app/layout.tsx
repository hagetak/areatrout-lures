import * as React from 'react';
import type { Metadata } from 'next';
import Script from 'next/script';
import { Box } from '@mui/material';
import ThemeRegistry from '@/src/components/ThemeRegistry';
import { Header } from '@/src/components/Header';
import { Footer } from '@/src/components/Footer';
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/utils';
import { AnalyticsListener } from '@/src/components/AnalyticsListener';

const ADSENSE_CLIENT_ID = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '').trim();

/** Cloudflare Web Analytics のトークン。空ならビーコンを読み込まない */
export function getCloudflareBeaconToken(): string {
  return (process.env.NEXT_PUBLIC_CF_BEACON_TOKEN || '').trim();
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${SITE_NAME}｜${SITE_TAGLINE}`,
  description:
    'エリアトラウト（管理釣り場）専用ルアーの比較図鑑。スプーン・クランク・ミノー・メタルバイブ・ボトムプラグを、自重(g)・全長(mm)・浮力(F/SS/S)・泳層・フック仕様・メーカーから横断比較できます。',
  openGraph: {
    siteName: SITE_NAME,
    locale: 'ja_JP',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
  ...(ADSENSE_CLIENT_ID
    ? {
        other: {
          'google-adsense-account': ADSENSE_CLIENT_ID,
        },
      }
    : {}),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cfBeaconToken = getCloudflareBeaconToken();

  return (
    <html lang="ja">
      <body>
        {ADSENSE_CLIENT_ID ? (
          <Script
            async
            strategy="afterInteractive"
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
            crossOrigin="anonymous"
          />
        ) : null}
        {cfBeaconToken ? (
          <Script
            defer
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: cfBeaconToken })}
          />
        ) : null}
        <AnalyticsListener />
        <ThemeRegistry>
          <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <Header />
            <Box sx={{ flex: 1 }}>{children}</Box>
            <Footer />
          </Box>
        </ThemeRegistry>
      </body>
    </html>
  );
}
