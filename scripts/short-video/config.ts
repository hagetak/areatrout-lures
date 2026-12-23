/**
 * ショート動画生成の設定。**別のサイトに移植するときは、主にこのファイルの「サイト固有」の部分を書き換える。**
 */
import fs from 'node:fs';
import path from 'node:path';
import { getAllBrands, getAllLures, getListedBrands } from '../../lib/data';
import type { SwimRange } from '../../lib/types';
import {
  formatHookSpec,
  formatLengthRange,
  formatWeightRange,
  getEffectiveLureTags,
  getLureAllBuoyancies,
  mapBodyMaterialToJapanese,
  mapBodyMaterialToShort,
  mapBuoyancyToJapanese,
  mapBuoyancyToShortCode,
  mapCategoryToJapanese,
  mapSwimRangeToJapanese,
  mapTargetFishToJapanese,
  mapWeightSystemToJapanese,
} from '../../lib/utils';
import {
  stripVideoStatus,
  type BgmPreset,
  type Closing,
  type GlossaryTerm,
  type VideoAssetMeta,
  type VideoCommand,
  type VideoMode,
} from '../../lib/shortVideo';

export const env = (k: string, d = '') => process.env[k] || d;

// ---------------------------------------------------------------------------
// 実行の設定（環境変数）

export const FIXTURE = env('VIDEO_FIXTURE') === 'true';
export const PROJECT_ID = env('GCP_PROJECT_ID');
export const GEMINI_LOCATION = env('GEMINI_LOCATION', 'global');
export const VEO_LOCATION = env('VEO_LOCATION', 'us-central1');
/** 台本を書くモデル */
export const GEMINI_MODEL = env('GEMINI_MODEL', 'gemini-3.8-flash');
/** 台本の採点・完成した動画の検査をするモデル（より強いモデルにすると判定が厳しく正確になる） */
export const CRITIC_MODEL = env('CRITIC_MODEL', GEMINI_MODEL);
export const VEO_MODEL = env('VEO_MODEL', 'veo-3.1-generate-001');
export const TTS_VOICE = env('TTS_VOICE', 'ja-JP-Neural2-C');
/** 空なら Actions の Artifacts のみ。素材ライブラリ（assets/）と Veo の使い回しにも使う */
export const GCS_BUCKET = env('GCS_VIDEO_BUCKET');
/**
 * Google Drive のマイドライブ直下のフォルダ名（空なら Drive にはコピーしない）。
 * コピーはワークフローの別のステップが rclone で行う。ここでは結果のコメント・現状にリンクの置き場所を作るだけ
 */
export const GDRIVE_FOLDER = env('GDRIVE_VIDEO_FOLDER');
export const MODE = (env('VIDEO_MODE', 'slide') === 'veo' ? 'veo' : 'slide') as VideoMode;
/** 新しく生成する Veo の本数の上限（slide は常に 0）。ライブラリの使い回しは数えない */
export const MAX_VEO = MODE === 'veo' ? Math.max(0, Number.parseInt(env('VEO_MAX_CLIPS', '1'), 10) || 0) : 0;
export const COMMAND = (env('VIDEO_COMMAND', 'review') as VideoCommand) || 'review';
export const ISSUE_NUMBER = env('ISSUE_NUMBER', 'manual');
export const ISSUE_TITLE = env('ISSUE_TITLE');
/** Issue の本文そのまま（一番上の「現状」を含む。前回までの実行の履歴を読むときだけ使う） */
export const ISSUE_BODY_RAW = env('ISSUE_BODY');
/** 「現状」を除いた本文（台本・指示として読む） */
export const ISSUE_BODY = stripVideoStatus(ISSUE_BODY_RAW);
export const ISSUE_COMMENTS_FILE = env('ISSUE_COMMENTS_FILE');
/** 既存の動画の Issue（.github/scripts/collect-existing-videos.cjs が書き出す）。重複を避けるために AI に渡す */
export const EXISTING_VIDEOS_FILE = env('EXISTING_VIDEOS_FILE');
/** 非公開リポジトリの添付ファイルを取得するときだけ使う */
export const GITHUB_TOKEN = env('GITHUB_TOKEN');
export const RUN_URL = env('RUN_URL', '(ローカル実行)');
export const BASE_URL = env('LOCAL_BASE_URL', 'http://localhost:3000');
export const WORK_DIR = path.join(process.cwd(), '.tmp-video');
/** 途中のファイル（Artifacts に入れない） */
export const PARTS_DIR = path.join(WORK_DIR, 'parts');
/** 1回の実行の時間の予算（分）。GitHub Actions の timeout より少し短くし、時間切れで成果を失わないようにする */
export const RUN_BUDGET_MIN = Number.parseInt(env('RUN_BUDGET_MIN', '25'), 10) || 25;

/** 台本の書き直しの回数の上限（最初の1回を含む） */
export const MAX_SCRIPT_ROUNDS = 3;
/** 動画の作り直しの回数の上限（最初の1回を含む）。Veo は使い回すので、作り直しで費用は増えない */
export const MAX_VIDEO_ROUNDS = 2;
/** これより低い台本は、`/video`（review）のとき作らずに相談する */
export const DISCUSS_BELOW = 60;

// ---------------------------------------------------------------------------
// 画面（9:16 縦一杯フルブリード。素材は画面全体に表示し、文字周りだけ濃い座布団を枠なしで重ねる）

export const W = 1080;
export const H = 1920;
export const FPS = 30;
/** ページのスクリーンショットをゆっくり下に送る速さ（見出しが上部フックに近づきすぎない緩やかな速度） */
export const PAN_PX_PER_SEC = 12;
export const MAX_MEDIA_BYTES = 300 * 1024 * 1024;
/** BGM のファイルを置くディレクトリ（リポジトリ内）。ここになければ、バケットの assets/bgm/ を探す */
export const BGM_DIR = path.join(process.cwd(), 'assets/bgm');
/** ビート間の基本の間（秒）と、最後のビートの後の余韻（秒） */
export const BEAT_GAP = 0.14;
export const END_TAIL = 0.9;
/** BGM の音量（ナレーションを邪魔しない大きさ）と、最後のフェードアウトの長さ（秒） */
export const BGM_VOLUME = 0.14;
export const BGM_FADE_OUT = 1.5;
/** 効果音（SE）のディレクトリと音量（ナレーションより 8〜10 dB 低く抑える） */
export const SE_DIR = path.join(process.cwd(), 'assets/se');
export const SE_VOLUME = 0.28;
/** 場面転換の効果音（SE）を鳴らすか（既定オフ。音源を差し替えたら VIDEO_ENABLE_SE=true または既定を true に戻す） */
export const ENABLE_SE = env('VIDEO_ENABLE_SE') === 'true';

/**
 * フルブリード 1080×1920 上のレイアウト定数（YouTube Shorts / TikTok / Instagram Reels 共通）。
 * - 背景映像は y=0..1920 まで途切れなく全面表示（下35%の色段差や枠線は置かない）
 * - 文字はすべて画面の下 35%（y >= 1248）より上、左右 120px 余白の内側に収める
 * - 主役のルアー写真やページ見出しは中央上段（y=245..895）に配置し、下の字幕帯（y=926..1238）と自然に分離する
 */
export const LAYOUT = {
  progressBarH: 4,
  headerH: 260,
  heroTop: 245,
  heroBottom: 895,
  lureCaptionY: 848,
  lureCaptionH: 64,
  telopY: 926,
  telopH: 92,
  captionY: 1024,
  captionH: 214,
  captionWidth: 15,
  maxTextW: 840,
  bottomLimit: Math.round(H * 0.65),
} as const;

// ---------------------------------------------------------------------------
// サイト固有（移植するときはここを書き換える）

/** 締めの一文の選択肢。Issue のチェックで指定されたときや、説明文の締めに使う */
const CLOSINGS: Closing[] = [
  { id: 'search', text: '続きは『エリアトラウトルアー図鑑』で検索', when: 'スペック・数値の比較や選び方が中心のとき（続きを調べたくなる人を指名検索へ）' },
  { id: 'catch', text: '次の1本が見つかる、エリアトラウトルアー図鑑', when: '管理釣り場のあるある・共感・季節感が中心のとき（余韻を残す）' },
];

export const SITE = {
  name: 'エリアトラウトルアー図鑑',
  /** AI に伝えるサイトの説明 */
  description:
    'エリアトラウト（管理釣り場）用ルアーの比較図鑑（areatrout-lure.com）。スプーン・クランク・ミノー・メタルバイブ・ボトムプラグを、自重・全長・浮力（F / SP / SS / S）・得意な泳層・標準フック仕様・メーカー・カラー展開で絞り込んで比べられる。収録はメーカー通常ラインナップの既製品のみ',
  /** 動画を見てほしい人 */
  audience: '管理釣り場（エリアトラウト）に通う釣り人。スプーンのウエイト選び・クランクの使い分け・カラーローテーションで迷っている初心者〜中級者',
  /** 締めの一文（既定） */
  cta: CLOSINGS[0].text,
  closings: CLOSINGS,
  /** 最後のビートがサイトページのときに案内するページ（比較・絞り込みツール） */
  ctaPage: { path: '/', focus: '件のエリアルアーが見つかりました' },
  /** サイト固有の基本読み（用語集の土台。data/video-glossary.json・ブランド名と合流する） */
  readings: [
    { term: 'areatrout-lure.com', reading: 'エリアトラウト・ルアー・ドット・コム' },
    { term: 'エリアトラウトルアー図鑑', reading: 'エリアトラウトルアーずかん' },
  ] as GlossaryTerm[],
  colors: { accent: '0xF76707', accent2: '0x38BDF8', bg: '0x0E1B33' },
  /**
   * BGM のプリセット（ファイルは assets/bgm/。一覧と入手先は assets/bgm/README.md）。
   * AI が動画の雰囲気に合う1曲を選ぶ。Issue に「BGM: harvest.mp3」のように書けば、それを優先する
   */
  bgmPresets: [
    { file: 'harvest.mp3', title: 'Harvest', artist: 'PeriTune', mood: 'アウトドアの王道アコースティック。定番ルアーの紹介・選び方（迷ったらこれ）' },
    { file: 'noraneko.mp3', title: '野良猫は宇宙を目指した', artist: 'しゃろう', mood: '軽快なピチカート。数値の比較・データ分布・豆知識の解説' },
    { file: 'honey-lemon.mp3', title: 'しゅわしゅわハニーレモン350ml', artist: 'しゃろう', mood: '爽快なポップ。「〇〇選」・放流・新作の特集' },
    { file: 'midori-no-keiryu.mp3', title: '緑の渓流', artist: '天野 七祈', mood: '透明感。水辺の景色・朝の釣り場の情景を見せる動画（Veo の背景など）' },
  ] as BgmPreset[],
  /** Veo の映像の統一感。新しく生成する映像は、すべてこの雰囲気にする（サイトと同じクール〜ニュートラルな自然光） */
  veoStyle:
    'calm Japanese managed trout fishing pond (area trout), clear blue-green water with gentle ripples, wooden or gravel bank, light ultralight spinning tackle and small colorful trout spoons, cool-neutral overcast natural daylight (5800K), cinematic shallow depth of field, slow smooth camera move, calm understated outdoor documentary look, no people faces, no brand logos, no warm golden-hour orange cast, no sepia or vintage filter',
  /**
   * 「見せる場所」（focus）に使える見出し。ページの種類ごと。撮影はスマホ表示なので、スマホで見える文言を書く
   */
  focusGuide: [
    'ルアーページ /lures/〇〇/: 指定なし（staticView: true 推奨）= ルアー名・図解・タグ / 「基本スペック」= 種別・浮力・素材・泳層・標準フック仕様の表 / 「サイズ・ウエイト展開」= 自重・全長・潜行深度・フックの表 / 「カラーラインナップ（メーカー標準色）」 / 「このルアーと比較されやすいエリアルアー」= 似たルアーのカード / 「こんなアングラーにおすすめ」',
    'トップ /: 指定なし = キャッチコピー / 「ルアー種別」「浮力タイプ」= 絞り込み / 「件のエリアルアーが見つかりました」= 絞り込み結果の件数とルアーカード',
    'メーカーページ /brands/〇〇/: 指定なし = メーカー名と紹介 / 「エリアトラウトルアー一覧」= そのメーカーのルアーカード',
    'ルアー一覧 /lures/: 指定なし = 一覧の先頭のルアーカード',
    '記事 /articles/〇〇/: 指定なし = タイトル / 一覧に書いた見出し',
  ],
  /** AI への指示のうち、エリアトラウトのジャンルに合わせる部分 */
  prompt: {
    genre: 'エリアトラウト（管理釣り場のルアーフィッシング）',
    hooks: [
      '二択判定: 「朝イチはスプーン？クランク？」「同じクランク、F と SS どっち？」「イワナ狙いはトゥイッチ？ボトムミノー？」',
      '思い込みの訂正: 「午後に釣れなくなる人、カラーより先にウエイトを見て」',
      '実データ分布: 「掲載ルアーを調べたら、1g以下のスプーンは〇本でした」',
      '泳層・ウエイト判定: 「中層の魚に2.4gのスプーン、速すぎ？」',
    ],
    veoExample: 'slow dolly shot along the bank of a calm managed trout pond in the morning, gentle ripples, ...',
    veoSceneExample: '朝の管理釣り場のポンド・放流直後の水面のざわつき・足元のかけ上がり',
    veoDescriptionExample: '朝の光が差す管理釣り場のポンドの水面',
    searchKeywords: 'エリアトラウト スプーン おすすめ / 管釣り クランク 使い分け / ルアー名 など',
    hashtags: '広い（#エリアトラウト #管理釣り場 #管釣り）と狭い（ルアー名・種別・ウエイト・メーカー）を混ぜる',
    dataFields: '種別・自重・全長・浮力・素材・得意な泳層・得意な操作・標準フック仕様・カラー展開・対象魚・タグ',
    generalFacts: '放流のタイミング・時間帯と活性・水温・水色（クリア／濁り）・ポンドとストリームの違い・シングルバーブレスのルール',
    factExample: '「ビート2で ハイバースト 1.6g を 28mm と言っているが、データは 26mm」',
    unsupported: '実売価格、釣果保証、プロの使用率、売上、大会の具体的な順位（データに無いもの）など',
    commentPromptExample: '「朝イチはスプーン派？クランク派？よく使うウエイトも教えて」',
    searchPhraseExample: '「エリアトラウトルアー図鑑 スプーン 1.0g」「エリアトラウトルアー図鑑 クランク SS」',
    researchKeywords: '「エリアトラウト」「管理釣り場 ルアー」「管釣り スプーン」「エリア クランク」',
    researchExamples: [
      'よくある悩み（放流後に釣れなくなる、追うけど食わない、ボトムでアタリが取れない、バラシ、フックの交換・バーブレス）',
      '選び方・比較（スプーンのウエイト、クランクの F と SS、カラーローテーション、ミノーイングでのイロモノ狙い（トゥイッチ・ダート・ボトムミノー）、ボトム系の出しどころ）',
      'あるある・意外なデータ分布、季節の話題（冬のエリアシーズン開幕・放流・大会シーズン・夏の高水温）、新作・流行',
    ],
  },
};

/** 用語集のファイル（表記・読み・意味）。動画で使う用語が増えたら、ここに足していく */
export const GLOSSARY_FILE = path.join(process.cwd(), 'data/video-glossary.json');

/** リポジトリ内ビジュアル素材（public/art/）のメタ情報ファイル */
export const VIDEO_ASSETS_FILE = path.join(process.cwd(), 'data/video-assets.json');

let videoAssetsCache: VideoAssetMeta[] | undefined;

/**
 * ショート動画で使えるリポジトリ内ビジュアル素材（data/video-assets.json）。
 * 実際に public/ 配下に存在するファイルだけを返す。
 */
export function siteVideoAssets(): VideoAssetMeta[] {
  if (videoAssetsCache) return videoAssetsCache;
  if (!fs.existsSync(VIDEO_ASSETS_FILE)) return (videoAssetsCache = []);
  try {
    const parsed = JSON.parse(fs.readFileSync(VIDEO_ASSETS_FILE, 'utf8')) as { assets?: VideoAssetMeta[] };
    const list = Array.isArray(parsed.assets) ? parsed.assets : [];
    const publicDir = path.join(process.cwd(), 'public');
    videoAssetsCache = list.filter((a) => {
      if (!a?.path || !a.path.startsWith('/art/') || a.path.includes('..')) return false;
      const abs = path.join(publicDir, a.path);
      return abs.startsWith(path.join(publicDir, 'art') + path.sep) && fs.existsSync(abs);
    });
  } catch {
    videoAssetsCache = [];
  }
  return videoAssetsCache;
}

export function videoAssetByPath(url: string): VideoAssetMeta | undefined {
  return siteVideoAssets().find((a) => a.path === url);
}

/**
 * サイトの用語集（基本読み → ブランド名・ルアー名の和名 → data/video-glossary.json）。
 * 後のものほど優先される。Issue・コメントの「読み: A=B」は実行時にさらに上書きする
 */
export function siteGlossary(): GlossaryTerm[] {
  const named = (name: string, nameJa?: string) =>
    nameJa && nameJa !== name && /[A-Za-z]{2}/.test(name) && !/[A-Za-z]{2}/.test(nameJa) ? [{ term: name, reading: nameJa }] : [];
  const brands: GlossaryTerm[] = getAllBrands().flatMap((b) => named(b.name, b.nameJa));
  const lures: GlossaryTerm[] = getAllLures().flatMap((l) => named(l.name, l.nameJa));
  let fromFile: GlossaryTerm[] = [];
  if (fs.existsSync(GLOSSARY_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(GLOSSARY_FILE, 'utf8')) as { terms?: GlossaryTerm[] };
      fromFile = Array.isArray(parsed.terms) ? parsed.terms : [];
    } catch {
      fromFile = [];
    }
  }
  return [...SITE.readings, ...brands, ...lures, ...fromFile];
}

/** 記事（content/articles/<slug>.md）。まだないサイトでは空 */
function readArticles(): { slug: string; title: string; heads: string[] }[] {
  const dir = path.join(process.cwd(), 'content/articles');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .flatMap((f) => {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src)?.[1] ?? '';
      if (/^draft:\s*true\s*$/m.test(fm)) return [];
      const title = /^title:\s*["']?(.+?)["']?\s*$/m.exec(fm)?.[1] ?? f.replace(/\.md$/, '');
      const heads = [...src.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim());
      return [{ slug: f.replace(/\.md$/, ''), title, heads }];
    });
}

/** AI に渡すサイトのページ一覧（事実の確認にも使う）と、撮影してよいパス */
export function siteCatalog(): { text: string; validPaths: Set<string> } {
  const brands = getListedBrands();
  const brandNames = new Map(brands.map((b) => [b.id, b.nameJa ? `${b.name}（${b.nameJa}）` : b.name]));
  const lures = getAllLures();
  const lureLines = lures.map((l) => {
    const sizes = l.variations
      .slice(0, 6)
      .map((v) => `${v.name} ${v.lengthMm !== undefined ? `${v.lengthMm}mm/` : ''}${v.weightG}g${v.depthRange ? ` 潜行${v.depthRange}` : ''}`)
      .join(', ');
    const buoyancy = getLureAllBuoyancies(l).map(mapBuoyancyToJapanese).join('・');
    const fish = l.targetFish.map(mapTargetFishToJapanese).join('・');
    const ranges = l.swimRange?.length ? l.swimRange.map(mapSwimRangeToJapanese).join('・') : '';
    const hook = formatHookSpec(l);
    const weightSys = l.weightSystem ? mapWeightSystemToJapanese(l.weightSystem) : '';
    const tags = getEffectiveLureTags(l);
    const name = l.nameJa && l.nameJa !== l.name ? `${l.nameJa}（${l.name}）` : l.name;
    return [
      `/lures/${l.slug}/`,
      `${brandNames.get(l.brandId) ?? l.brandId} ${name}`,
      `${mapCategoryToJapanese(l.category)}・${buoyancy}・${mapBodyMaterialToJapanese(l.bodyMaterial)}${weightSys ? `・${weightSys}` : ''}${hook ? `・${hook}` : ''}`,
      sizes,
      `対象魚: ${fish}${ranges ? ` / 泳層: ${ranges}` : ''}`,
      ...(l.colors?.length ? [`カラー${l.colors.length}色`] : []),
      ...(tags.length ? [tags.join('・')] : []),
      ...(l.image ? [`製品画像: ${l.image}`] : []),
    ].join(' | ');
  });
  const articles = readArticles();
  const articleLines = articles.map((a) => `/articles/${a.slug}/ | 記事「${a.title}」${a.heads.length ? ` | 見出し: ${a.heads.join(' / ')}` : ''}`);
  const brandPages = brands.map((b) => `/brands/${b.slug}/ | メーカー ${brandNames.get(b.id)}`);
  const validPaths = new Set<string>([
    '/',
    '/lures/',
    '/brands/',
    ...lures.map((l) => `/lures/${l.slug}/`),
    ...brands.map((b) => `/brands/${b.slug}/`),
    ...(articles.length ? ['/articles/', ...articles.map((a) => `/articles/${a.slug}/`)] : []),
  ]);
  const text = [
    '/ | トップページ（比較ツール。種別・浮力・メーカー・素材・自重・全長・泳層・フック仕様・発売年で絞り込める）',
    '/lures/ | ルアー一覧',
    ...lureLines,
    ...brandPages,
    ...articleLines,
  ].join('\n');
  return { text, validPaths };
}

/**
 * ビルド時点の lures.json / brands.json から正確な集計値を算出し、
 * AI が数字を捏造・ズレさせずに企画・台本・data-stat カードを書けるようにする。
 */
export function siteCatalogStats(): string {
  const lures = getAllLures();
  const brands = getListedBrands();
  const total = lures.length;
  const variations = lures.flatMap((l) => l.variations);
  const today = new Date().toISOString().slice(0, 10);
  const countBy = (fn: (l: (typeof lures)[number]) => string | undefined) => {
    const m = new Map<string, number>();
    for (const l of lures) {
      const k = fn(l);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const pct = (n: number, base = total) => `${Math.round((n / Math.max(1, base)) * 100)}%`;
  const fmt = (entries: [string, number][], base = total) => entries.map(([k, n]) => `${k} ${n}本(${pct(n, base)})`).join(' / ');

  const categories = countBy((l) => mapCategoryToJapanese(l.category));
  const buoyancies = countBy((l) => mapBuoyancyToJapanese(l.buoyancy));
  const materials = countBy((l) => mapBodyMaterialToJapanese(l.bodyMaterial));

  const rangeCount = (r: SwimRange) => lures.filter((l) => l.swimRange?.includes(r)).length;
  const surface = rangeCount('surface');
  const mid = rangeCount('mid');
  const bottom = rangeCount('bottom');

  const hasMicro = lures.filter((l) => l.variations.some((v) => v.weightG <= 1.0)).length;
  const hasStd = lures.filter((l) => l.variations.some((v) => v.weightG > 1.0 && v.weightG <= 2.5)).length;
  const hasHeavy = lures.filter((l) => l.variations.some((v) => v.weightG >= 3)).length;

  const single = lures.filter((l) => l.hookType === 'single').length;
  const deadSlow = lures.filter((l) => (l.retrieveStyle ?? []).includes('dead-slow')).length;
  const beginner = lures.filter((l) => (l.tags ?? []).includes('初心者おすすめ')).length;
  const valuePick = lures.filter((l) => (l.tags ?? []).includes('コスパ優秀')).length;

  return [
    `集計日: ${today}（全 ${total} モデル / ${brands.length} メーカー / ウエイト・サイズ展開 ${variations.length} バリエーション）`,
    `- 種別: ${fmt(categories)}`,
    `- 代表浮力別: ${fmt(buoyancies)} ※スプーン・メタルバイブはシンキング扱い`,
    `- ボディ素材別: ${fmt(materials)}`,
    `- 得意な泳層（重複あり）: 表層 ${surface}本(${pct(surface)}) / 中層 ${mid}本(${pct(mid)}) / ボトム ${bottom}本(${pct(bottom)})`,
    `- ウエイト展開あり: 1.0g以下 ${hasMicro}本(${pct(hasMicro)}) / 1.0〜2.5g ${hasStd}本(${pct(hasStd)}) / 3g以上 ${hasHeavy}本(${pct(hasHeavy)})`,
    `- 注目: シングルフック標準 ${single}本 / デッドスロー対応 ${deadSlow}本 / 初心者おすすめ ${beginner}本 / コスパ優秀 ${valuePick}本`,
  ].join('\n');
}

/** ルアー画像のパス（/images/lures/...）から、画面に添える短いルアー名＋スペック文字列を返す */
export function lureCaptionForImage(url: string): string | undefined {
  if (!url.startsWith('/images/lures/')) return undefined;
  const l = getAllLures().find((item) => item.image === url);
  if (!l) return undefined;
  const brand = getListedBrands().find((b) => b.id === l.brandId);
  const brandLabel = brand?.nameJa || brand?.name;
  const lureLabel = l.nameJa || l.name;
  const title = brandLabel && !lureLabel.toLowerCase().includes(brandLabel.toLowerCase()) ? `${brandLabel} ${lureLabel}` : lureLabel;
  const buoyancy = getLureAllBuoyancies(l).map(mapBuoyancyToShortCode).join('/');
  const spec = `${buoyancy}・${mapBodyMaterialToShort(l.bodyMaterial)}・${formatLengthRange(l.variations)} / ${formatWeightRange(l.variations)}`;
  const shortTitle = title.length > 24 ? `${title.slice(0, 23)}…` : title;
  return `${shortTitle} ｜ ${spec}`;
}
