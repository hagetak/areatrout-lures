import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';

export const alt = 'エリアトラウトルアー図鑑｜スプーン・クランク・ミノー・バイブを横断比較';
export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

function loadPngDataUri(relPath: string): string | null {
  try {
    const buf = readFileSync(join(process.cwd(), relPath));
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export default async function Image() {
  const bgUri = loadPngDataUri('public/art/site/ogp-bg.png');
  const iconUri = loadPngDataUri('public/art/icon/brand-mark-128.png');

  return new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          background: 'linear-gradient(135deg, #0E2240 0%, #174A80 52%, #1B6A8F 100%)',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#FFFFFF',
          padding: '60px',
          fontFamily: 'sans-serif',
          overflow: 'hidden',
        }}
      >
        {bgUri ? (
          <img
            src={bgUri}
            alt=""
            width={1200}
            height={630}
            style={{
              position: 'absolute',
              inset: 0,
              width: '1200px',
              height: '630px',
              objectFit: 'cover',
              opacity: 0.72,
            }}
          />
        ) : null}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(125deg, rgba(10, 22, 44, 0.84) 0%, rgba(16, 38, 72, 0.68) 55%, rgba(14, 42, 70, 0.54) 100%)',
          }}
        />
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              marginBottom: 26,
            }}
          >
            {iconUri ? (
              <img
                src={iconUri}
                alt=""
                width={52}
                height={52}
                style={{
                  width: '52px',
                  height: '52px',
                  borderRadius: '12px',
                }}
              />
            ) : null}
            <div
              style={{
                fontSize: 26,
                color: '#DBEAFE',
                letterSpacing: '0.08em',
                padding: '8px 24px',
                borderRadius: 999,
                border: '1px solid rgba(191, 219, 254, 0.38)',
                background: 'rgba(16, 38, 72, 0.65)',
              }}
            >
              エリアトラウトルアー図鑑
            </div>
          </div>
          <div
            style={{
              fontSize: 68,
              fontWeight: 800,
              marginBottom: 24,
              textAlign: 'center',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span>今日の</span>
            <span style={{ color: '#FFD166' }}>「当たりルアー」</span>
            <span>が見つかる。</span>
          </div>
          <div
            style={{
              fontSize: 26,
              color: '#E8EFF8',
              textAlign: 'center',
            }}
          >
            スプーン・クランク・ミノー・バイブを自重・泳層・フック仕様で横断比較
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
