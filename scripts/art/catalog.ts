/**
 * エリアトラウトルアー図鑑（areatrout-lures）のアセット定義カタログ。
 *
 * 画風・色調の基本方針:
 * - サイト内は管理釣り場（エリア）のポンドの水面・波紋・小さなトラウトスプーンがモチーフ（人物・ロゴ・特定製品は描かない）
 * - サイトの配色（ポンドブルー #1D4E89 × オレ金オレンジ #F76707）に合わせる
 * - AI 特有の暖色バイアス（オレンジ/アンバー/ゴールデンアワー寄り）を避け、クール〜ニュートラルな自然昼光（5800K）
 * - AI 特有の紙・布・キャンバス・セピア・ビンテージ・油絵調テクスチャを徹底排除
 */

export type Kind = 'icon' | 'site' | 'common';

export type AspectRatio = '1:1' | '3:4' | '4:3' | '9:16' | '16:9';

export interface Asset {
  kind: Kind;
  key: string;
  /** 出力先（リポジトリルートからの相対パス） */
  out: string;
  /** 出力フォーマット */
  format: 'webp' | 'png';
  /** 出力サイズ（px） */
  w: number;
  h: number;
  /** 生成時のアスペクト比 */
  aspect: AspectRatio;
  /** 生成プロンプト（英語） */
  prompt: string;
  /** 用途メモ（--dry-run・ドキュメント用） */
  usage: string;
  /** トリミング時の重心位置（sharp position） */
  position?: 'centre' | 'top' | 'bottom' | 'left' | 'right';
}

/**
 * AI 特有の暖色・紙/布/セピア質感を避ける共通ディレクティブ。
 */
export const ANTI_AI_SLOP =
  'Crisp modern digital clarity, clean smooth digital photography finish. ' +
  'Strictly cool-neutral natural daylight white balance (5800K). ' +
  'No warm orange tint, no golden-hour yellow cast, no amber filter, no sepia tone, ' +
  'no vintage look, no retro film grain, no paper texture, no parchment, no canvas or linen fabric weave, ' +
  'no painterly brushstrokes, no oil painting feel, no oversaturated HDR glow, no fantasy lighting, ' +
  'no text, no letters, no numbers, no watermark, no border, no frame.';

/**
 * エリア（管理釣り場）の写真調の共通スタイル。過剰な演出を避け、澄んだポンドの落ち着いたリアル感に統一する。
 */
export const AREA_PHOTO_STYLE =
  'Authentic Japanese outdoor photography shot on a modern full-frame digital camera with a sharp prime lens, crisp focus and natural depth of field. ' +
  'Calm Japanese managed trout fishing pond (area trout), clear blue-green water (#1D4E89 to #38BDF8 tones) with gentle concentric ripples, ' +
  'calm understated documentary atmosphere, soft cool overcast daylight, no people, no faces, no brand logos, no product labels. ' +
  ANTI_AI_SLOP;

/**
 * アイコン用の共通スタイル。極小サイズ（16x16 favicon）でも一目でわかるクリーンなモダン仕上げ。
 */
export const ICON_STYLE =
  'Clean modern flat-to-semi-realistic emblem icon with crisp smooth digital surfaces, subtle cool specular highlights, and a strong readable silhouette. ' +
  'Centered single motif with generous even breathing room around all edges (safe for circular cropping and small icon sizes). ' +
  'Smooth deep navy-to-pond-blue background (#14365F to #1D5FA0) with subtle light-blue ripple accents (#BFDBFE). ' +
  'Strictly cool-neutral background palette; the only warm color allowed is the orange-gold of the spoon itself. No paper or cloth texture, no canvas grain, no vintage badge grunge, ' +
  'no ornate filigree border, no text, no letters, no numbers, no watermark.';

export function catalog(): Asset[] {
  return [
    // =========================================================================
    // 1. マスターブランドアイコン（favicon / app icon / Header の原版）
    // =========================================================================
    {
      kind: 'icon',
      key: 'brand-mark',
      out: 'public/art/icon/brand-mark.webp',
      format: 'webp',
      w: 512,
      h: 512,
      aspect: '1:1',
      usage: 'マスターアイコン（favicon / apple-icon / PWA / Headerロゴを自動派生）',
      prompt:
        'A single small teardrop-shaped trout fishing spoon lure in glossy orange-and-gold (#F76707 to #FFD166) with a tiny split ring and a single barbless hook, ' +
        'floating diagonally above two or three soft concentric water ripple rings. ' +
        ICON_STYLE,
    },

    // =========================================================================
    // 2. サイト内ビジュアル
    // =========================================================================
    {
      kind: 'site',
      key: 'hero-area',
      out: 'public/art/site/hero-area.webp',
      format: 'webp',
      w: 1600,
      h: 900,
      aspect: '16:9',
      usage: 'トップページ HeroSection 背景（左〜中央は文字の視認性のため静かな暗めの水面、右側に控えめな波紋）。OGP 背景にも派生',
      prompt:
        'Wide calm low-angle view across the surface of a clear Japanese managed trout pond in the soft blue hour just after dawn. ' +
        'The left and center are calm dark navy-blue water with clean negative space for overlaid text; on the right, a few soft concentric ripple rings spread where a small lure just landed. ' +
        'A distant blurred tree line on the far bank. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'site',
      key: 'banner-lures',
      out: 'public/art/site/banner-lures.webp',
      format: 'webp',
      w: 1600,
      h: 400,
      aspect: '16:9',
      position: 'centre',
      usage: 'ルアー一覧ページのバナー（横長 4:1 にトリミング。中央帯に構図を寄せる）',
      prompt:
        'Wide horizontal close-up of the calm surface of a clear managed trout pond, composed for a wide 4:1 crop across the middle band: ' +
        'gentle overlapping ripple rings and soft light reflections on blue-green water, clean open negative space on the left half. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'site',
      key: 'banner-brands',
      out: 'public/art/site/banner-brands.webp',
      format: 'webp',
      w: 1600,
      h: 400,
      aspect: '16:9',
      position: 'centre',
      usage: 'メーカー一覧・このサイトについてのバナー（横長 4:1）',
      prompt:
        'Wide horizontal view of a quiet Japanese managed trout fishing area: a calm pond with a simple wooden or gravel bank in the foreground and a soft tree line beyond, ' +
        'composed for a wide 4:1 crop across the middle band, cool overcast morning light, empty of people. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'site',
      key: 'placeholder-lure',
      out: 'public/art/site/placeholder-lure.webp',
      format: 'webp',
      w: 1200,
      h: 900,
      aspect: '4:3',
      usage: 'ルアー画像が無いときの汎用プレースホルダー（public/images/placeholder.png にも派生）',
      prompt:
        'Minimalist clean overhead photograph looking straight down at calm clear blue-green pond water with very faint soft ripples, ' +
        'evenly lit, flat and uncluttered, ideal as a neutral product placeholder background. ' +
        AREA_PHOTO_STYLE,
    },

    // =========================================================================
    // 3. 汎用背景（ショート動画の背景にも使う）
    // =========================================================================
    {
      kind: 'common',
      key: 'underwater-texture',
      out: 'public/art/common/underwater-texture.webp',
      format: 'webp',
      w: 1600,
      h: 900,
      aspect: '16:9',
      usage: '暗めのクールな水中背景（データ図解・テキストの下地）',
      prompt:
        'Clean subtle underwater photograph of a clear managed trout pond with soft natural cool-cyan light caustics near the upper edge and a smooth dark gravel bottom softly out of focus below. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'common',
      key: 'area-vertical',
      out: 'public/art/common/area-vertical-9x16.webp',
      format: 'webp',
      w: 1080,
      h: 1920,
      aspect: '9:16',
      position: 'centre',
      usage: 'ショート動画のフルブリード縦背景（上にルアー画像を重ねても見やすい静かな水面）',
      prompt:
        'Vertical photograph looking down at the calm surface of a clear managed trout pond: soft concentric ripple rings in the lower third, ' +
        'calm dark blue water with open negative space in the upper and middle areas for overlaid content. ' +
        AREA_PHOTO_STYLE,
    },
  ];
}
