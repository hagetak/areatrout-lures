import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { getAllLures, getBrandBySlug, getLureBySlug } from '@/lib/data';
import { mapCategoryToJapanese, mapBuoyancyToJapanese } from '@/lib/utils';

export const dynamic = 'force-static';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export function generateStaticParams(): { slug: string }[] {
  return getAllLures().map((lure) => ({ slug: lure.slug }));
}

function loadPngDataUri(relPath: string): string | null {
  try {
    const buf = readFileSync(join(process.cwd(), relPath));
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lure = getLureBySlug(slug);
  const brand = lure ? getBrandBySlug(lure.brandId) : undefined;

  const bgUri = loadPngDataUri('public/art/site/ogp-bg.png');
  const iconUri = loadPngDataUri('public/art/icon/brand-mark-128.png');

  if (!lure || !brand) {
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
            fontFamily: 'sans-serif',
          }}
        >
          <div style={{ fontSize: 48, fontWeight: 700 }}>エリアトラウトルアー図鑑</div>
        </div>
      ),
      { ...size }
    );
  }

  // 重さ展開の文字列（例: 0.6/1.0/1.6g）
  const weights = Array.from(
    new Set(
      lure.variations
        .map((v) => v.weightG)
        .filter((w): w is number => typeof w === 'number' && Number.isFinite(w))
    )
  ).sort((a, b) => a - b);
  const weightText = weights.length > 0 ? `${weights.join('/')}g` : '';

  // ルアー表示名
  const displayName =
    lure.nameJa && lure.nameJa !== lure.name
      ? `${lure.name}（${lure.nameJa}）`
      : lure.name;

  const categoryName = mapCategoryToJapanese(lure.category);
  const buoyancyName = mapBuoyancyToJapanese(lure.buoyancy);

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
              'linear-gradient(125deg, rgba(10, 22, 44, 0.88) 0%, rgba(16, 38, 72, 0.74) 55%, rgba(14, 42, 70, 0.6) 100%)',
          }}
        />
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            maxWidth: '1080px',
          }}
        >
          {/* ヘッダー: サイト名 & ブランド */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              marginBottom: 32,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              {iconUri ? (
                <img
                  src={iconUri}
                  alt=""
                  width={44}
                  height={44}
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '10px',
                  }}
                />
              ) : null}
              <div
                style={{
                  fontSize: 22,
                  color: '#DBEAFE',
                  letterSpacing: '0.06em',
                  padding: '6px 20px',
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
                fontSize: 26,
                fontWeight: 700,
                color: '#93C5FD',
                padding: '6px 18px',
                borderRadius: 8,
                background: 'rgba(147, 197, 253, 0.12)',
                border: '1px solid rgba(147, 197, 253, 0.28)',
              }}
            >
              {brand.name}
            </div>
          </div>

          {/* メイン: ルアー名 */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 36,
              width: '100%',
            }}
          >
            <div
              style={{
                fontSize: displayName.length > 20 ? 56 : 68,
                fontWeight: 800,
                color: '#FFFFFF',
                textAlign: 'center',
                lineHeight: 1.2,
                textShadow: '0 4px 20px rgba(0,0,0,0.5)',
              }}
            >
              {displayName}
            </div>
          </div>

          {/* スペック情報カード群 */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '20px',
              flexWrap: 'wrap',
              width: '100%',
            }}
          >
            {/* 種類 */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '12px 28px',
                borderRadius: 14,
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                minWidth: '160px',
              }}
            >
              <div style={{ fontSize: 16, color: '#94A3B8', marginBottom: 4 }}>種別</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: '#FFD166' }}>{categoryName}</div>
            </div>

            {/* 浮力 */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '12px 28px',
                borderRadius: 14,
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                minWidth: '160px',
              }}
            >
              <div style={{ fontSize: 16, color: '#94A3B8', marginBottom: 4 }}>浮力</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: '#38BDF8' }}>{buoyancyName}</div>
            </div>

            {/* 重さ展開 */}
            {weightText ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '12px 28px',
                  borderRadius: 14,
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  minWidth: '200px',
                }}
              >
                <div style={{ fontSize: 16, color: '#94A3B8', marginBottom: 4 }}>重さ展開</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: '#4ADE80' }}>{weightText}</div>
              </div>
            ) : null}
          </div>

          {/* フッター説明 */}
          <div
            style={{
              marginTop: 36,
              fontSize: 22,
              color: '#CBD5E1',
              textAlign: 'center',
            }}
          >
            スペック・重さ展開・使いどころを比較
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
