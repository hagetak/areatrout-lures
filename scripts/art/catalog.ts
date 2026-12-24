/**
 * エリアトラウトルアー図鑑（areatrout-lures）のアセット定義カタログ。
 *
 * 画風・色調の基本方針:
 * - サイト内は管理釣り場（エリア）のポンドの水面・波紋・小さなトラウトスプーンがモチーフ（人物・ロゴ・特定製品は描かない）
 * - サイトの配色（ポンドブルー #1D4E89 × オレ金オレンジ #F76707）に合わせる
 * - AI 特有の暖色バイアス（オレンジ/アンバー/ゴールデンアワー寄り）を避け、クール〜ニュートラルな自然昼光（5800K）
 * - AI 特有の紙・布・キャンバス・セピア・ビンテージ・油絵調テクスチャを徹底排除
 */

export type Kind = 'icon' | 'site' | 'sns' | 'highlight' | 'common';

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

    // =========================================================================
    // 4. SNS 用素材（X / YouTube / Instagram / TikTok）。文字なしで作り、文字入り版は postprocess で合成する
    // =========================================================================
    {
      kind: 'sns',
      key: 'x-header-clean',
      out: 'assets/sns/x/x-header-clean.png',
      format: 'png',
      w: 1500,
      h: 500,
      aspect: '16:9',
      position: 'centre',
      usage: 'X ヘッダー（1500x500・文字なし。文字入りの x-header.png を自動で合成）',
      prompt:
        'Wide panoramic low-angle view across the calm surface of a clear Japanese managed trout pond, composed for a wide 3:1 crop across the middle band. ' +
        'The left half is calm dark navy-blue water with clean open negative space; on the right third, soft concentric ripple rings spread where a small spoon lure just landed. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'sns',
      key: 'yt-banner-clean',
      out: 'assets/sns/youtube/yt-banner-clean.png',
      format: 'png',
      w: 2560,
      h: 1440,
      aspect: '16:9',
      usage: 'YouTube チャンネルバナー（2560x1440・文字なし。中央のセーフエリアに文字を入れた yt-banner.png を自動で合成）',
      prompt:
        'Wide 16:9 photograph of a quiet Japanese managed trout fishing pond in soft cool morning light. ' +
        'The horizontal center band is calm deep blue water with gentle ripple rings, a clean balanced focal strip; a soft tree line frames the top third and a simple gravel bank the bottom third. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'sns',
      key: 'yt-thumb-bg',
      out: 'assets/sns/youtube/yt-thumb-bg-16x9.png',
      format: 'png',
      w: 1280,
      h: 720,
      aspect: '16:9',
      usage: 'YouTube 通常動画のサムネイル・X の告知カードの共通背景（16:9。左2/3は文字とルアーを置く場所）',
      prompt:
        'Single continuous seamless wide photograph from one camera lens (never split-screen, never collage, no dividing line). ' +
        'Close to the surface of a clear managed trout pond: on the right, a rainbow trout rises just under the surface in crisp focus, ' +
        'while calm blue water recedes into soft smooth bokeh across the left and center of the frame. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'sns',
      key: 'ig-feed-bg',
      out: 'assets/sns/instagram/ig-feed-bg-4x5.png',
      format: 'png',
      w: 1080,
      h: 1350,
      aspect: '3:4',
      position: 'centre',
      usage: 'Instagram フィード投稿・カルーセル表紙の共通背景（4:5 = 1080x1350）',
      prompt:
        'Vertical editorial photograph looking down at the calm surface of a clear managed trout pond. ' +
        'Smooth blue-green water with faint ripple rings fills the central area, leaving clean low-clutter space for overlaid lure specs and cards; a soft reflection of trees frames the top edge. ' +
        AREA_PHOTO_STYLE,
    },
    {
      kind: 'sns',
      key: 'short-vertical-bg',
      out: 'assets/sns/youtube/yt-shorts-cover-bg.png',
      format: 'png',
      w: 1080,
      h: 1920,
      aspect: '9:16',
      usage: '縦のショート動画（YouTube Shorts / Instagram Reels / TikTok）共通のカバーと背景（9:16 = 1080x1920）',
      prompt:
        'Single continuous seamless vertical 9:16 photograph shot from one camera perspective (never split-screen, never diptych, never collage, no horizontal seam). ' +
        'Looking gently down across a calm Japanese managed trout pond: a soft distant tree line at the top, calm blue water with spreading ripple rings in the center, ' +
        'and clear shallow water over a smooth gravel bottom in the quiet foreground. ' +
        AREA_PHOTO_STYLE,
    },

    // =========================================================================
    // 5. Instagram ハイライトカバー（4種・同じトーン）
    // =========================================================================
    {
      kind: 'highlight',
      key: 'ig-highlight-spoon',
      out: 'assets/sns/instagram/ig-highlight-spoon.png',
      format: 'png',
      w: 1080,
      h: 1080,
      aspect: '1:1',
      usage: 'Instagram ハイライトカバー「スプーン」',
      prompt:
        'Single centered emblem of one small teardrop-shaped trout fishing spoon lure in glossy orange-and-gold with a tiny split ring and a single barbless hook, angled slightly. ' +
        ICON_STYLE,
    },
    {
      kind: 'highlight',
      key: 'ig-highlight-plug',
      out: 'assets/sns/instagram/ig-highlight-plug.png',
      format: 'png',
      w: 1080,
      h: 1080,
      aspect: '1:1',
      usage: 'Instagram ハイライトカバー「クランク・プラグ」',
      prompt:
        'Single centered emblem of one small chubby crankbait fishing lure for trout with a short clear diving lip and a single barbless hook, side view, simple light-blue and white body. ' +
        ICON_STYLE,
    },
    {
      kind: 'highlight',
      key: 'ig-highlight-pond',
      out: 'assets/sns/instagram/ig-highlight-pond.png',
      format: 'png',
      w: 1080,
      h: 1080,
      aspect: '1:1',
      usage: 'Instagram ハイライトカバー「釣り場・ポンド」',
      prompt:
        'Single centered clean emblem of a calm pond: three smooth concentric light-blue ripple rings on deep blue water with one small leaf floating at the center. ' +
        ICON_STYLE,
    },
    {
      kind: 'highlight',
      key: 'ig-highlight-color',
      out: 'assets/sns/instagram/ig-highlight-color.png',
      format: 'png',
      w: 1080,
      h: 1080,
      aspect: '1:1',
      usage: 'Instagram ハイライトカバー「カラー・ローテーション」',
      prompt:
        'Single centered clean emblem of three small trout spoon lures fanned out side by side, in muted green, glossy orange-gold and pale pink, arranged like a color chart. ' +
        ICON_STYLE,
    },
  ];
}
