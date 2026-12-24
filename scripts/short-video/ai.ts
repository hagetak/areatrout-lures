/**
 * AI の3つの役割。
 * - 構成作家（writeScript）: 台本を書く。批評家・検査の指摘があれば書き直す
 * - 批評家（critiqueScript）: 台本を採点基準と事実で厳しく採点する（書いた AI とは別の呼び出し・低い温度）
 * - 検査（inspectVideo）: 完成した動画そのものを見て採点する（Gemini は動画を直接見られる）
 */
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { Schema, ThinkingLevel, Type } from '@google/genai';
import {
  CARD_TEMPLATES,
  describeExistingVideos,
  describeGlossary,
  describeVideoAssets,
  detectRepeatedVisibilityIssues,
  ExistingVideo,
  findAttachmentUrls,
  formatOf,
  GlossaryTerm,
  hasUserScript,
  isAllowedMediaUrl,
  normalizeCritique,
  normalizeQa,
  parseCardDataJson,
  parseSourceCell,
  parseVideoIssue,
  planToIssueScript,
  relevantCatalog,
  routeCtaScene,
  sanitizeCardSpec,
  SCENE_CHARS,
  SCENE_RANGE,
  SceneSource,
  SCRIPT_PASS,
  SCRIPT_RUBRIC,
  ScriptCritique,
  ScriptReview,
  SE_TYPES,
  SeType,
  ShortVideoPlan,
  splitDiscussion,
  summarizeExistingVideo,
  TELOP_MAX,
  TOTAL_CHARS,
  VIDEO_FORMATS,
  VIDEO_PASS,
  VIDEO_RUBRIC,
  VideoCommand,
  VideoFormatId,
  VideoQa,
  VideoScene,
  VideoSummary,
} from '../../lib/shortVideo';
import { callTimeoutMs, withRetry } from '../../lib/retry';
import {
  COMMAND,
  CRITIC_MODEL,
  ENABLE_SE,
  EXISTING_VIDEOS_FILE,
  GCS_BUCKET,
  GEMINI_MODEL,
  ISSUE_BODY,
  ISSUE_COMMENTS_FILE,
  ISSUE_NUMBER,
  ISSUE_TITLE,
  MAX_VEO,
  SITE,
  siteCatalogStats,
  siteGlossary,
  siteVideoAssets,
} from './config';
import { gemini, LibraryItem } from './gcp';

// ---------------------------------------------------------------------------
// 入力（Issue・やり取り・素材）

export async function readComments(): Promise<{ author: string; body: string; createdAt: string }[]> {
  if (!ISSUE_COMMENTS_FILE || !existsSync(ISSUE_COMMENTS_FILE)) return [];
  return JSON.parse(await fs.readFile(ISSUE_COMMENTS_FILE, 'utf8'));
}

let existingCache: VideoSummary[] | undefined;
/** 既存の動画（実行中の Issue 自身は除く）。ファイルがなければ空 */
export async function existingVideos(): Promise<VideoSummary[]> {
  if (existingCache) return existingCache;
  if (!EXISTING_VIDEOS_FILE || !existsSync(EXISTING_VIDEOS_FILE)) return (existingCache = []);
  const raw = JSON.parse(await fs.readFile(EXISTING_VIDEOS_FILE, 'utf8')) as ExistingVideo[];
  existingCache = raw.filter((v) => String(v.number) !== ISSUE_NUMBER).map(summarizeExistingVideo);
  return existingCache;
}

const EXISTING_GUIDE = `「この動画」と、テーマ・切り口・フック・取り上げるルアーが同じにならないようにする。
同じテーマを扱うなら、切り口（誰向けか・何と比べるか・どの川の悩みか）とフックをはっきり変える。
［done］は投稿済み・作成済み、［proposal］は提案中、［closed］は見送ったもの（同じ切り口は避ける）`;

/** Issue 本文・コメントに貼られた素材と、その前後の説明（AI がどの場面で使うか判断するため） */
function describeAttachments(texts: string[]): string {
  const lines: string[] = [];
  for (const text of texts) {
    for (const url of findAttachmentUrls(text)) {
      const i = text.indexOf(url);
      const context = text.slice(Math.max(0, i - 120), i + url.length + 60).replace(/\s+/g, ' ').replace(url, '<この素材>');
      lines.push(`- ${url}\n  前後の文: ${context}`);
    }
    for (const gs of text.match(/gs:\/\/[^\s)|]+/g) ?? []) {
      if (isAllowedMediaUrl(gs, GCS_BUCKET)) lines.push(`- ${gs}`);
    }
  }
  const unique = [...new Set(lines)];
  return unique.length > 0 ? unique.join('\n') : '（なし）';
}

function describeLibrary(items: LibraryItem[]): string {
  if (items.length === 0) return '（なし）';
  const group = (kind: LibraryItem['kind'], title: string) => {
    const list = items.filter((i) => i.kind === kind);
    return list.length
      ? [`${title}:`, ...list.slice(0, 80).map((i) => `- ${i.url}（${i.label}${i.meta.tags ? `｜${i.meta.tags}` : ''}）`)]
      : [];
  };
  return [...group('broll', '背景映像（media として使う）'), ...group('image', '画像')].join('\n') || '（なし）';
}

/** BGM の選択肢（プリセット + ライブラリの BGM） */
function bgmOptions(library: LibraryItem[]): { values: string[]; text: string } {
  const presets = SITE.bgmPresets.map((p) => ({ value: p.file, text: `- ${p.file}: 「${p.title}」${p.artist}｜${p.mood}` }));
  const lib = library.filter((i) => i.kind === 'bgm').map((i) => ({ value: i.url, text: `- ${i.url}: ${i.label}` }));
  const all = [...presets, ...lib];
  return { values: [...all.map((o) => o.value), 'none'], text: all.length ? all.map((o) => o.text).join('\n') : '（なし）' };
}

let glossaryCache: GlossaryTerm[] | undefined;
/** サイトの用語（読み・意味）。一度だけ読む */
export function glossary(): GlossaryTerm[] {
  return (glossaryCache ??= siteGlossary());
}

/** AI に渡す【用語】: 意味のある用語と、読みが決まっている語の一覧 */
function glossaryForPrompt(): string {
  const terms = glossary();
  return [describeGlossary(terms), `読みが決まっている語: ${[...new Set(terms.map((t) => t.term))].join(' / ')}`].filter(Boolean).join('\n');
}

/** 台本を AI に見せる形（表＋音・間＋読み＋投稿用の項目） */
function planForReview(plan: ShortVideoPlan): string {
  const cues = plan.scenes
    .map((s, i) => {
      const parts = [s.pauseBefore ? `pauseBefore=${s.pauseBefore}s` : '', ENABLE_SE && s.se ? `se=${s.se}` : ''].filter(Boolean);
      return parts.length ? `ビート${i + 1}: ${parts.join(', ')}` : '';
    })
    .filter(Boolean);
  return [
    planToIssueScript(plan),
    `### 音・間の指定\n${cues.length ? cues.join(' / ') : '（なし）'}`,
    ...(plan.readings?.length ? [`### 読みの指定\n${plan.readings.map((r) => `${r.term}=${r.reading}`).join('、')}`] : []),
    ...(plan.commentPrompt ? [`### 固定コメント案（二択）\n${plan.commentPrompt}`] : []),
    ...(plan.searchPhrase ? [`### 具体的な検索キーワード\n${plan.searchPhrase}`] : []),
    `### YouTube のタイトル\n${plan.youtubeTitle ?? '（なし）'}`,
    `### 投稿の説明文\n${plan.caption}\n${plan.hashtags.join(' ')}`,
    ...(plan.bgm ? [] : ['### BGM\nなし']),
  ].join('\n');
}

/** 台本が使っている締めの一文（Issue で明示チェックされたときのみ強制） */
export function closingOf(fixed?: string) {
  return fixed ? SITE.closings.find((c) => c.id === fixed) : undefined;
}

const rolesOf = (id: string | undefined) => formatOf(id).roles.map((r, i) => `  - ビート${i + 1}: ${r.replace('〈サイト名〉', SITE.name)}`).join('\n');

/**
 * 尺と構成のルール。format を渡すとその構成の役割（採点・人が構成を指定したとき）、
 * 渡さなければ構成の型の一覧（台本を書く AI が選ぶ）
 */
const STRUCTURE_RULES = (format?: VideoFormatId, fixedClosing?: string) => {
  const chosenClosing = closingOf(fixedClosing);
  const closingRule = chosenClosing
    ? `- 最終ビートのナレーションは、Issue のオプションで指定された締めの一文「${chosenClosing.text}」で締める（一字一句そのまま。文字数に含める）`
    : `- 最終ビートまたは締めは、視聴者が3秒で答えられる二択の問いかけ、または「${SITE.name}」での具体的な条件絞り込みで締める（例: 「${SITE.cta}」）`;
  return `
${
  format
    ? `- ${SCENE_RANGE[0]}〜${SCENE_RANGE[1]} ビート（基本 6 ビート）。構成は「${formatOf(format).label}」。役割:\n${rolesOf(format)}`
    : `- ${SCENE_RANGE[0]}〜${SCENE_RANGE[1]} ビート（基本 6 ビート）。構成の型から、テーマに最も合うものを1つ選んで format に書き、その役割に従う（迷ったら compare）:\n${VIDEO_FORMATS.map((f) => `  - ${f.id}（${f.label}）: ${f.when}\n${rolesOf(f.id).replace(/^ {2}/gm, '    ')}`).join('\n')}`
}
- ナレーション（narrationPart）は各ビート全角 ${SCENE_CHARS[0]}〜${SCENE_CHARS[1]} 文字（6ビートなら平均 18〜22 文字で短く切る）、合計 ${TOTAL_CHARS[0]}〜${TOTAL_CHARS[1]} 文字（約 20〜25 秒）。合計 ${TOTAL_CHARS[1]} 文字を超えないよう必ず数えて削る
- テロップ（telopText）は page / media / veo ビートで全角 ${TELOP_MAX} 文字以内の1行（画面の要点・数字・対比ラベル。上部フックや字幕の繰り返しにしない）。card ビートはカード自体に見出しがあるため空文字 "" にする
- 中盤（ビート 4 付近）に必ず「条件による反転・落とし穴（でも〇〇な川・状況なら逆 / ただし〜）」を入れ、そのビートに pauseBefore: 0.28${ENABLE_SE ? ' と se: "whoosh"' : ''} を設定する
${ENABLE_SE ? '- SE（se）は 1 動画あたり合計 3〜5 回までに絞る（ビート1に impact、反転ビートに whoosh、最終判定・まとめに decide、データ/表の追加に click）' : '- 効果音（se）は現在オフのため、全ビート "none" にする'}
${closingRule}
- commentPrompt には、固定コメント用の「3秒で答えられる二択」（例: ${SITE.prompt.commentPromptExample}）を必ず入れる
- hookText は画面上部に出す未解決の問い・対比（全角15文字以内。対象者・対立・未解決の問いを含め、挨拶は絶対に入れない）`;
};

const RUBRIC_TEXT = SCRIPT_RUBRIC.map((r) => `- ${r.label}（${r.max}点）: ${r.guide}`).join('\n');

// ---------------------------------------------------------------------------
// 構成作家

// Vertex AI の responseSchema 状態数上限を超えないよう、card の入れ子項目は flat な JSON 文字列で受け取り parseCardDataJson / sanitizeCardSpec で検証する
const sceneSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    sceneNumber: { type: Type.INTEGER, description: `1〜${SCENE_RANGE[1]}` },
    sourceKind: { type: Type.STRING, enum: ['card', 'page', 'media', 'veo'] },
    cardTemplate: {
      type: Type.STRING,
      enum: [...CARD_TEMPLATES, 'none'],
      description: 'sourceKind が card のとき必須（vs-depth / range-fit / data-stat / summary-table）。card 以外は none',
    },
    cardDataJson: {
      type: Type.STRING,
      description: 'sourceKind が card のとき必須。テンプレート固有の項目を1行のJSON文字列で書く。card 以外は空文字',
    },
    path: { type: Type.STRING, description: 'page のとき。【撮影できるページ】のパスのみ' },
    focus: { type: Type.STRING, description: 'page のとき、画面の上のほうに出す見出し（【見せる場所】の言葉）。ページ先頭やルアー画像を見せるときは空' },
    scrollOffsetY: { type: Type.INTEGER, description: 'page のとき、focus からさらに下へずらす量（CSS px）。通常は 0' },
    staticView: { type: Type.BOOLEAN, description: 'page のとき、スクロールせず静止で見せたいなら true（ルアー写真や表を固定表示するとき）。通常は false' },
    mediaUrl: { type: Type.STRING, description: 'media のとき。【使える素材】【素材ライブラリ】の URL、ルアー画像のパス（/images/lures/...）、または【リポジトリ内の背景素材】（/art/...）' },
    veoPrompt: { type: Type.STRING, description: 'veo のとき。英語。製品名・ブランド・文字なしの汎用的な映像' },
    veoDescription: { type: Type.STRING, description: `veo のとき。素材ライブラリに残す日本語の説明（30文字以内。例: ${SITE.prompt.veoDescriptionExample}）` },
    overlayImage: { type: Type.STRING, description: 'media / veo の映像の上に重ねる画像（ルアー画像のパスなど）。なければ空' },
    narrationPart: { type: Type.STRING, description: `このビートのナレーション（全角${SCENE_CHARS[0]}〜${SCENE_CHARS[1]}文字の短い話し言葉）` },
    telopText: { type: Type.STRING, description: `page/media/veo 時の要点テロップ（全角${TELOP_MAX}文字以内・1行）。card のときは空文字 ""` },
    se: { type: Type.STRING, enum: [...SE_TYPES, 'none'], description: 'このビートの冒頭で鳴らす効果音。通常は none' },
    pauseBefore: { type: Type.NUMBER, description: 'このビートの直前に挟む無音ブレイク（秒）。中盤の条件反転の直前だけ 0.28 を指定し、通常は 0' },
  },
  required: ['sceneNumber', 'sourceKind', 'cardTemplate', 'cardDataJson', 'narrationPart', 'telopText'],
};

const writerSchema: Schema = {
  type: Type.OBJECT,
  // 切り口 → 構成 → 台本（plan）を先に確定させてから changes を書かせる（plan に入れ忘れた変更を changes に書く食い違いを防ぐ）
  propertyOrdering: ['angles', 'chosenAngle', 'format', 'plan', 'verdict', 'score', 'reasons', 'changes', 'problems', 'proposals'],
  properties: {
    angles: {
      type: Type.ARRAY,
      description: '台本を書く前に考える切り口の案（つかみの型が違うものを3つ）',
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, description: 'つかみの型（二択判定・症状→処方・データ分布・泳層・ウエイト判定・買う前の注意）' },
          hook: { type: Type.STRING, description: '最初の一言（全角22文字以内。未解決の問い）' },
          why: { type: Type.STRING, description: 'なぜ手が止まるか・サイトの実データの何で裏付けるか・中盤でどう反転させるか（60文字以内）' },
        },
        required: ['type', 'hook', 'why'],
      },
    },
    chosenAngle: { type: Type.INTEGER, description: '台本にした切り口の番号（angles の 1 始まり）' },
    format: { type: Type.STRING, enum: VIDEO_FORMATS.map((f) => f.id), description: '構成の型' },
    verdict: { type: Type.STRING, enum: ['go', 'improved', 'discuss'] },
    score: { type: Type.INTEGER, description: '最終的な台本で見込める伸び。1〜5' },
    reasons: { type: Type.ARRAY, items: { type: Type.STRING } },
    changes: { type: Type.ARRAY, items: { type: Type.STRING }, description: '元の台本・狙い（または前回の台本）から、上の plan で実際に変えた点' },
    problems: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'discuss のときの問題点' },
    proposals: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'discuss のときの代案（2〜3個）' },
    plan: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING },
        hookText: { type: Type.STRING, description: '画面上部に出す未解決の問い・対比。全角15文字以内' },
        youtubeTitle: { type: Type.STRING, description: '検索キーワードを含む全角40文字以内' },
        scenes: { type: Type.ARRAY, items: sceneSchema, description: `${SCENE_RANGE[0]}〜${SCENE_RANGE[1]}ビート（基本6ビート）` },
        commentPrompt: { type: Type.STRING, description: `固定コメント用の3秒二択質問（例: ${SITE.prompt.commentPromptExample}）` },
        searchPhrase: { type: Type.STRING, description: `サイトでの具体的な検索フレーズ（例: ${SITE.prompt.searchPhraseExample}）` },
        caption: { type: Type.STRING },
        hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
        selectedBgmFile: { type: Type.STRING, description: '【BGM】から動画の雰囲気に最も合う1曲。合うものがなければ none' },
        readings: {
          type: Type.ARRAY,
          description: '読み上げの読みの指定。【用語】にない英字の語や、Issue・コメントで読み方を指定された語。なければ空',
          items: {
            type: Type.OBJECT,
            properties: {
              term: { type: Type.STRING, description: 'ナレーションでの表記（例: HI BURST）' },
              reading: { type: Type.STRING, description: 'カタカナ・ひらがなの読み（例: ディーコンタクト）' },
            },
            required: ['term', 'reading'],
          },
        },
      },
      required: ['title', 'hookText', 'youtubeTitle', 'scenes', 'commentPrompt', 'searchPhrase', 'caption', 'hashtags', 'selectedBgmFile'],
    },
  },
  required: ['angles', 'chosenAngle', 'format', 'verdict', 'score', 'reasons', 'changes', 'problems', 'proposals', 'plan'],
};

interface AiScene {
  sceneNumber?: number;
  sourceKind: 'card' | 'page' | 'media' | 'veo';
  cardTemplate?: string;
  cardDataJson?: string;
  card?: Record<string, unknown>;
  path?: string;
  focus?: string;
  scrollOffsetY?: number;
  staticView?: boolean;
  mediaUrl?: string;
  veoPrompt?: string;
  veoDescription?: string;
  overlayImage?: string;
  narrationPart: string;
  telopText?: string;
  se?: string;
  pauseBefore?: number;
}

function toScene(s: AiScene): VideoScene {
  const rescuedFromPath = s.path?.trim().startsWith('card:') ? parseSourceCell(s.path) : undefined;
  const validCard =
    s.sourceKind === 'card' || rescuedFromPath?.kind === 'card'
      ? (parseCardDataJson(s.cardTemplate, s.cardDataJson, { bucket: GCS_BUCKET }) ??
          sanitizeCardSpec(s.card, { bucket: GCS_BUCKET }) ??
          (rescuedFromPath?.kind === 'card' ? sanitizeCardSpec(rescuedFromPath.card, { bucket: GCS_BUCKET }) : undefined))
      : undefined;
  if (s.sourceKind === 'card' && !validCard) {
    console.warn(
      `  ⚠️ ビート${s.sceneNumber ?? '?'} の card 指定を解釈できなかったためページにフォールバックします: cardTemplate=${JSON.stringify(s.cardTemplate)} cardDataJson=${JSON.stringify((s.cardDataJson ?? '').slice(0, 180))}`
    );
  }
  const source: SceneSource =
    validCard
      ? { kind: 'card', card: validCard }
      : s.sourceKind === 'media' && s.mediaUrl
        ? { kind: 'media', url: s.mediaUrl }
        : s.sourceKind === 'veo' && s.veoPrompt
          ? { kind: 'veo', prompt: s.veoPrompt, description: s.veoDescription || undefined }
          : { kind: 'page', path: s.path && !s.path.trim().startsWith('card:') ? s.path : '/' };
  const isPage = source.kind === 'page';
  const isCard = source.kind === 'card';
  const focus = isPage ? s.focus?.trim() || undefined : undefined;
  const scrollY = isPage && typeof s.scrollOffsetY === 'number' && s.scrollOffsetY >= 0 ? s.scrollOffsetY : undefined;
  const se = ENABLE_SE && s.se && (SE_TYPES as readonly string[]).includes(s.se) ? (s.se as SeType) : undefined;
  const pauseBefore = typeof s.pauseBefore === 'number' && s.pauseBefore >= 0.15 ? Math.min(0.4, s.pauseBefore) : undefined;
  return {
    source,
    line: s.narrationPart ?? '',
    telop: isCard ? undefined : s.telopText || undefined,
    focus,
    scrollY: focus && scrollY === 0 ? undefined : scrollY,
    ...(isPage && s.staticView ? { pan: false } : {}),
    overlay: !isPage && !isCard ? s.overlayImage || undefined : undefined,
    ...(se ? { se } : {}),
    ...(pauseBefore ? { pauseBefore } : {}),
  };
}

/** 台本の対象になる Issue（既定は実行中の Issue。提案のときは、これから作る Issue の下書き） */
export interface IssueInput {
  title: string;
  body: string;
  comments: { author: string; body: string; createdAt: string }[];
}

export async function currentIssue(): Promise<IssueInput> {
  return { title: ISSUE_TITLE, body: ISSUE_BODY, comments: await readComments() };
}

export interface WriterInput {
  catalogText: string;
  library: LibraryItem[];
  /** 前回の台本と、その採点・検査の指摘（書き直しのとき） */
  feedback?: { plan: ShortVideoPlan; notes: string };
  /** 対象の Issue（省略時は実行中の Issue） */
  target?: IssueInput;
  /** 新しく生成してよい Veo の本数（省略時は実行の設定） */
  maxVeo?: number;
  command?: VideoCommand;
  /** 既存の動画の一覧（省略時はファイルから読む） */
  existing?: string;
}

export async function writeScript({ catalogText, library, feedback, target, maxVeo = MAX_VEO, command = COMMAND, existing }: WriterInput): Promise<ScriptReview> {
  const others = existing ?? describeExistingVideos(await existingVideos());
  const src = target ?? (await currentIssue());
  const issue = parseVideoIssue(src.title, src.body, SITE.closings);
  const asIs = issue.asIs || command === 'as-is';
  const fixedClosing = issue.closing;
  // 提案の Issue（AI が書いた台本が埋め込まれている）。本文の台本は人のものではない
  const isProposal = src.body.includes('ai-checked-plan');
  const comments = src.comments;
  // 作成 → コメント → 作成 … の順に読む。土台は「最後に作った台本」、最優先はその後の人のコメント
  const talk = splitDiscussion(comments, src.body);
  const repeatedVis = asIs ? { escalate: false, visibilityHits: 0, failedVideoCount: 0 } : detectRepeatedVisibilityIssues(comments);
  const fromLatest = !asIs && talk.latestScript ? parseVideoIssue(src.title, talk.latestScript, SITE.closings).script : undefined;
  const base = fromLatest && hasUserScript(fromLatest) ? fromLatest : issue.script;
  const baseIsLatest = base === fromLatest;
  // 構成（型）を固定するのは、人が本文で決めたとき（と as-is）だけ。AI が選んだ型は、コメントの指示で変えられる
  const lockedFormat = asIs || (!baseIsLatest && !isProposal) ? issue.script.format : undefined;
  const quote = (c: { createdAt: string; body: string }) => `--- ${c.createdAt}\n${c.body.slice(0, 4000)}`;
  const userScript = hasUserScript(base)
    ? planToIssueScript({
        title: '',
        hook: base.hook ?? '（未記入）',
        format: base.format,
        scenes: (base.scenes ?? []).map((r) => ({
          source: r.source ?? { kind: 'page', path: '（AI に任せる）' },
          line: r.line ?? '（未記入）',
          telop: r.telop,
          focus: r.focus,
          scrollY: r.scrollY,
          pan: r.pan,
          overlay: r.overlay,
        })),
        caption: '',
        hashtags: [],
        bgm: base.bgm,
      })
    : '（台本なし。狙いから台本を作る）';

  const bgm = bgmOptions(library);
  const prompt = `
あなたは、日本の${SITE.prompt.genre}系ショート動画（YouTube Shorts・TikTok・Instagram Reels）の構成作家兼編集者です。
「${SITE.name}」（${SITE.description}）を紹介する縦型動画の台本を作ります。
視聴者: ${SITE.audience}

# 何を作るか
ルアー紹介やサイト宣伝ではなく、**見たアングラーが「自分の川ならどっちを選ぶ？」を 20〜25 秒で判定できる参加・診断型の縦型ショート動画**を作る。
- 宣伝っぽさより「現場での失敗（レンジ外し・スレさせる・ウエイト選びのミス）を避けられる / 今の状況に合う次の1本を選べる」実用価値を最優先する。役立つ動画ほど保存・コメント・指名検索される
- 最初の 0〜2 秒で未解決の問い（対象者＋対立/意外性＋まだ答えを言わない）を突き刺し、中盤で「でも〇〇な川・状況なら逆」の条件反転を入れ、最後に保存したくなる整理と3秒で答えられる二択コメントで締める
- 低品質な動画を出すくらいなら作らない方が良い、という基準で考える

# 尺と構成（厳守）${STRUCTURE_RULES(lockedFormat, fixedClosing)}

# 良い台本の条件（別の AI がこの基準で厳しく採点する。合格は ${SCRIPT_PASS} 点以上・事実の誤りゼロ）
${RUBRIC_TEXT}

# 切り口を考える（台本を書く前に。angles に書く）
狙いの方向性（テーマ・対象のルアー・伝えたいこと）は変えずに、つかみの型が違う切り口を3つ考える。
- 一番強いのは「思い込みの訂正」「実測データ分布の意外性」「水深・泳層・活性（放流直後／スレた午後）など具体的な現場条件での判定」。【集計データ】から意外な偏り・希少な組み合わせ・定番比率を掘れないかまず探す
- それぞれ「0〜2秒で手が止まる未解決の問いになっているか」「【集計データ】やサイトのデータで裏付けられるか」「ビート1で見せる映像があるか」で比べ、最も強い1つを chosenAngle に選んで台本にする
- 人が台本・フック・切り口を指定していれば、それを選ぶ（angles は参考として出す）。コメントで「2つ目の切り口で」のように選ばれていれば、前回の結果コメントの「切り口の案」のその番号を使う
- 書き直しで、前回の採点の「つかみ」や「映像と内容の一致」が低いなら、前回と違う切り口を選び直してよい

# つかみの型（例をそのまま使わず、狙いと実データに合わせる）
${SITE.prompt.hooks.map((h) => `- ${h}`).join('\n')}

# 話し言葉・テンポ・効果音（音声合成で読み上げる）
- 1ビートは ${SCENE_CHARS[0]}〜${SCENE_CHARS[1]} 文字の短文でテンポよく切る（合計 ${TOTAL_CHARS[0]}〜${TOTAL_CHARS[1]} 文字）。挨拶・前置き・「いかがでしたか」・「〜なんです」の連発は禁止
- 中盤の条件反転ビート（「でも〇〇な川なら逆」「ただし〜」の直前）に \`pauseBefore: 0.28\`${ENABLE_SE ? ' と `se: "whoosh"`' : ''} を入れ、無音ブレイクで視聴者の注意を引き戻す
${
  ENABLE_SE
    ? `- 効果音（se）は1動画あたり3〜5回を目安に役割固定で使う（最大6回まで）:
  - ビート1（フック）: \`impact\`
  - データ提示・切り替え: \`click\`
  - 中盤の条件反転・転換: \`whoosh\`
  - 最終判定・保存まとめ: \`decide\``
    : '- 効果音（se）は現在オフのため、全ビート `"none"` にする'
}
- 数字は漢数字（「三〜五グラム」など）ではなく算用数字（「50mm」「4.5g」「0.5〜1.0m」）で書く（読み上げと字幕の見やすさのため）
- 英字の略語・記号を続けて並べない（「50mm」「4.5g」「0.3〜0.8m」のような数字と単位は書いてよい。読みは自動で直す）
- 【用語】にある語は、その表記のまま書く（読みは自動で直す）。同じ語を英字とカタカナで混ぜない
- 【用語】にない英字の語（ルアー名・型番など）を使うなら、その読みを readings に入れる。Issue・コメントで読み方を指定されたら、必ず readings に入れる
- 【難読語】泳層・釣果・放流・居着き・魚影など読み間違えやすい漢字の語は、【用語】にある語を使うか、readings に読みを入れる
- ナレーション（字幕）や上部フックとテロップで同じ文を繰り返さない。とくにビート1のテロップはフックの言い換えにせず、対比ラベルや数字（例: 「S vs HS」「50mm 4.5g」）にする

# 映像（メインはサイト。基本はサイト画面を映し、見づらくなる場面は図解カードで表現する）
- 各ビートの映像は、そのとき話している内容をそのまま見せる（画面でルアーAを映しながらルアーBの話をするなど、映像と話の食い違いは禁止）
- 【素材のルール（厳守）】素材はルアーの製品画像（\`/images/lures/...\`）だけを使う。ブランドのロゴ（\`/images/brands/...\` や URL に logo を含む画像）やパッケージ・外箱の画像を単独で使わない
- **メインはサイト（\`sourceKind: "page"\`）**。まずサイト画面（ルアー写真・トップ \`/\` の比較/絞り込み UI・スペック等）で分かりやすく映せるかを考え、**1 動画に最低 1 ビートは必ずサイト画面（\`page\`）を含める**
- とくにトップページ \`/\` の比較・絞り込み UI（\`focus: "ルアー種別"\` や \`"件のエリアルアーが見つかりました"\`）を見せるとサイトの価値がひと目で伝わる。**できれば締めのセリフ（検索導線・CTA ビート）とともにトップ \`/\` を映す**。ただし全体構成を見て別の位置（絞り込みの実演・証拠カットなど）のほうが自然なら、無理にその場限りでねじ込まず全体の流れに合わせて配置する
- **データ図解カード（\`sourceKind: "card"\`）の枚数上限はなし**。スマホ縦画面＋字幕だと文字が潰れる・表や数値の比較が見づらくなる・長文が背景に被るビートは、サイト画面に固執せず積極的に \`card\` で表現してよい（同じテンプレートの連続は避けるが、別内容なら 1 動画内で複数回使ってよい）。\`cardTemplate\` にテンプレート名、\`cardDataJson\` に下記の有効な 1 行 JSON 文字列を入れる:
  1. \`vs-depth\`（水中断面アニメーション VS 図）: 浮力（F / SP / S / HS）・泳層・沈下速度・素材違いの対比や冒頭フックに最適（\`leftBuoyancy\` / \`rightBuoyancy\` は \`floating\` / \`suspending\` / \`sinking\` / \`heavy-sinking\`、\`highlight\` は \`both\` / \`left\` / \`right\`。任意で \`leftSpec\` / \`rightSpec\`、\`leftDepth\` / \`rightDepth\`、両方揃う場合のみ \`leftImage\` / \`rightImage\` に \`/images/lures/...\` を指定可）
     ルアーの形は \`leftShape\` / \`rightShape\`（\`spoon\` / \`crank\` / \`minnow\` / \`vibration\`）で指定する。浮力は \`floating\` / \`suspending\` / \`slow-sinking\` / \`sinking\` / \`heavy-sinking\`（スプーン・メタルバイブは \`sinking\`）
     例: \`{"title":"同じ30mmでも泳ぐ層が違う","leftLabel":"フローティング (F)","leftShape":"crank","leftSub":"止めると浮く・上層","leftBuoyancy":"floating","leftSpec":"30mm / 2.5g","leftDepth":"表層〜0.6m","rightLabel":"スローシンキング (SS)","rightShape":"crank","rightSub":"止めてもレンジ維持","rightBuoyancy":"slow-sinking","rightSpec":"30mm / 2.8g","rightDepth":"中層〜ボトム","highlight":"both"}\`
  2. \`range-fit\`（ポンドの泳層適合断面図）: 釣り場の水深（cm）と魚の活性（\`activity\`: \`high\` 放流直後・高活性 / \`normal\` / \`low\` スレ・低活性）に対して、ルアーの泳層（潜行深度・カウントダウンで通す層）が魚のいる層に合っているか・底を叩いていないかを見せるときに最適。全長が非公表のスプーンは \`lengthMm\` を省略する
     例: \`{"title":"水深1.5mのポンド × 2.4gスプーン","fieldLabel":"放流直後のポンド","waterDepthCm":150,"activity":"high","lureLabel":"2.4g スプーン","shape":"spoon","weightG":2.4,"buoyancy":"sinking","depthMinCm":10,"depthMaxCm":60,"note":"上ずった放流魚には表層〜上層を早めに通す"}\`
  3. \`data-stat\`（アニメーション棒グラフ）: **【集計データ】の実測本数・割合（例: 〇〇本 / 〇〇％）や出典つき数値があるときだけ使う**（\`bars\` は2〜4本。架空スコア・印象値で棒グラフを作るのは厳禁）
     例: \`{"title":"掲載ルアーの種別","bigNumber":"40%","bigLabel":"スプーンが最多","bars":[{"label":"スプーン","value":23,"display":"23本 (40%)","accent":true},{"label":"クランク","value":16,"display":"16本 (28%)","accent":false},{"label":"ミノー","value":9,"display":"9本 (16%)","accent":false}],"footnote":"エリアトラウトルアー図鑑 集計"}\`（数字は必ず【集計データ】の値を使う）
  4. \`summary-table\`（保存用早見表）: 判定・まとめのビート（例: 締めの1つ前）に最適（\`rows\` は2〜4行＋\`searchHint\` に検索導線ピル。最後の CTA ビートでトップ \`/\` の比較 UI を映す流れと相性が良い。全体構成上ここを締めにする場合は、別のビートで必ずサイト画面を映す）
     例: \`{"title":"保存用：時間帯別スプーンのウエイト","rows":[{"condition":"朝イチ・放流直後","pick":"2g前後の派手色","note":"早めに巻く"},{"condition":"日中・通常","pick":"1.5g前後の中間色","note":"レンジを刻む"},{"condition":"スレた午後","pick":"1g以下の地味色","note":"デッドスロー"}],"searchHint":"エリアトラウトルアー図鑑 スプーン 1.0g"}\`
- \`card\` を使うビートでは、カード自体が見出しと図解を持つため \`telopText\` は必ず空文字 \`""\` にする
- サイトのページ（\`sourceKind: "page"\`）では、ルアー写真（\`staticView: true\` で固定表示）やトップ \`/\` の比較・絞り込み UI のように、スマホ縦画面でも一目で伝わる場面を選ぶ。記事ページ（\`/articles/...\`）や長文・細かい表は字幕と被って見づらくなりやすいため、見づらい場合は無理に \`page\` にせず \`card\` を使う
- ルアーページのトップ（ルアー名・画像・タグ）を見せたいとき、またはコメントで「スクロールしない」「固定で見せる」と指示されたときは、focus を空にして staticView を true にする
  【見せる場所】
${SITE.focusGuide.map((g) => `  - ${g}`).join('\n')}
- 同じ見た目のビートを続けない（同じページなら見せる場所を変える。同じ \`card\` テンプレートを連続させない）
- 比較テーマ（浮力・素材・サイズの違いなど）では、可能なら同じサイズ帯や同シリーズ内の違いなど条件が揃ったルアー同士で比べる
- ビート1は、動きのある映像（添付動画・素材ライブラリの背景映像・\`vs-depth\` / \`data-stat\` カード・Veo）または視認性の高い画面を優先する
- 【リポジトリ内の背景素材（/art/...）】は \`slide\` モードでも Veo 費用なしで使える補助素材。**無理に使う必要はなく、\`page\` と \`card\` だけで分かりやすくトンマナが揃うなら使わなくてよい**
  - 使う場合は動画全体のトンマナ（色調・質感・動き）を最優先で統一し、**1 動画あたり最大 1〜2 ビートまで**を目安に本当に効く場面だけ選ぶ（同じ素材の連続は不可）
  - \`card\`（深緑×データ図解）主体の動画では、風景静止画を急に挟むと浮きやすい。使うなら暗め水中トーンで馴染む \`/art/common/underwater-texture.webp\`＋ルアー \`overlayImage\` や、魚種を明示する 1 カット（\`species-yamame.webp\` / \`species-iwana.webp\`）に絞る
  - \`veo\`（動く映像）を使う動画では、似た背景の静止画 \`/art/...\` を並べると静止画との質感差が目立つため原則混在させない
- 背景映像・水中素材の上にルアー画像を重ねる（overlayImage）と、トンマナを保ちながら中身を具体的にできる（例: \`mediaUrl: "/art/common/underwater-texture.webp"\` に \`overlayImage: "/images/lures/..."\` を重ねる）
- 素材の優先順: 人が添付した実写 > サイトのページ（一目で伝わる画面。特にトップ \`/\` の比較UI・ルアー写真）＆データ図解カード（見づらい比較・数値・早見表に上限なし） > トンマナが揃う場合のみリポジトリ内の背景素材（/art/...）や素材ライブラリ > 新しい Veo
- 新しい Veo は最大 ${maxVeo} 本${maxVeo > 0 ? `。製品名・ブランド・文字を含まない汎用的な映像にして、ほかの動画でも使い回せるようにする。雰囲気は「${SITE.veoStyle}」。被写体・カメラの動き・光を英語で具体的に書く（例: "${SITE.prompt.veoExample}"）` : '（今回は使えない。sourceKind に veo を使わない）'}
- 新しい Veo には、素材ライブラリに残す日本語の説明（veoDescription）を付ける（次に選ぶときの手がかりになる）

# BGM（selectedBgmFile）
動画の雰囲気・題材に最も合う1曲を選ぶ（ナレーションの下で小さく流れる）。迷ったら1曲目。
${bgm.text}

# 投稿用・参加導線
- youtubeTitle: 検索されるキーワード（${SITE.prompt.searchKeywords}）を含む全角40文字以内
- commentPrompt: 固定コメントで視聴者が3秒で答えられる二択の問いかけ（例: ${SITE.prompt.commentPromptExample}）。「感想をください」のような漠然とした問いは不可
- searchPhrase: 視聴者が自分の条件を絞り込むための具体的な検索フレーズ（例: ${SITE.prompt.searchPhraseExample}）。広告ではなく比較図鑑ツール名として案内する
- caption: 1行目はフックと同じ内容。全体で2〜3文。最後に「${closingOf(fixedClosing)?.text ?? SITE.cta}」
- hashtags: 5個。${SITE.prompt.hashtags}

# 判断の方針
1. 狙いと台本で伸びるかを 1〜5 で評価する
2. 伸びにくい場合は、**狙いの方向性（テーマ・対象のルアー・伝えたいこと）を変えずに**台本を直す。直したら verdict は "improved"、直す必要がなければ "go"。**できる限りこちらを選ぶ**
3. "discuss" は、方向性を保ったままでは良い動画にならない場合だけ（例: テーマが狭すぎる、見せられるものがない、伝えたいことが矛盾している）。problems に問題点、proposals に代案を2〜3個、plan にはたたき台
4. 人が書いた台本の言い回し・素材の指定は尊重する。ルールに合わない部分だけ直し、変えた点はすべて changes に書く。
   ただし、「今回の指示」があれば、台本より**今回の指示を優先**する（同じ点への指示が複数あれば後のものを優先）
5. changes には、実際に plan に書いた内容だけを書く（書いていない変更を書かない）
${asIs ? '6. 【今回は「この台本のまま作る」指定】人が書いた項目は一字一句変えないこと（ほかのルールより優先）。（AI に任せる）（未記入）の項目だけを補う。verdict は "go"' : ''}

# 事実のルール（最重要）
- ルアーの${SITE.prompt.dataFields}は【撮影できるページ】および【集計データ】の通りに書く
- 掲載本数や割合を言うときは、必ず【集計データ】の正確な数字を使う（推測や古い数字を使わない）
- 【数のルール（混同厳禁）】本数・件数・割合は、何を数えた数か（掲載モデル数、重さの展開数、カラー数など）が分かるように言う。別々に数えた数を足したり混ぜたりしない。\`card:data-stat\` の \`footnote\` には、何を数えた数かを必ず書く
- 同一シリーズ内に複数バリエーション（例: 50S / 50HS / 45S）がある場合、代表浮力だけでなくバリエーション列を確認して矛盾のない表現にする
- ${SITE.prompt.generalFacts}のような一般的な事実は、動画の狙いの「根拠」（出典つき）に書かれている範囲なら書いてよい
- データにも根拠にもない事実（${SITE.prompt.unsupported}）を断定しない。「最強」「絶対」「神」「100%釣れる」などの誇張コピーは使わない

# Issue
タイトル: ${src.title}
動画の狙い:
${issue.goal}

# 土台の台本
${
  baseIsLatest
    ? '前回作った動画の台本（AI が書いたもの）。これを土台に、今回の指示と前回の指摘を反映して直す:'
    : isProposal
      ? '提案のときに AI が書いた台本（たたき台。人が書いたものではないので、今回の指示・採点の指摘に合わせて自由に直してよい）:'
      : '人が書いた台本:'
}
${userScript}

# 今回の指示（最優先。${talk.latestReview ? '前回の動画を見た人のコメント' : '人のコメント'}。古い順）
指示（素材・言い回し・読み・構成など）は、必ずすべて台本に反映する。反映した点は changes に書く
${talk.newInstructions.length ? talk.newInstructions.map(quote).join('\n\n') : '（なし）'}
${
  talk.latestReview
    ? `
# 前回の動画への採点・検査の所見（今回の指示と食い違えば、今回の指示を優先。それ以外はできるだけ取り入れる）
${talk.latestReview.slice(0, 6000)}
`
    : ''
}${
  talk.earlierInstructions.length
    ? `
# それより前の指示（古い順。前回までに反映済みのはず）
土台の台本で守られているかを1つずつ確かめ、守られていなければ反映する（反映したら changes に書く）。今回の指示と食い違う点は、今回の指示を優先
${talk.earlierInstructions.map(quote).join('\n\n').slice(-12000)}
`
    : ''
}
${
  repeatedVis.escalate && repeatedVis.guidance
    ? `
# 視認性・スコア改善のための切替指示（重要・今回の指示と食い違わない範囲で必ず従う）
${repeatedVis.guidance}
`
    : ''
}# 集計データ（ビルド時点の実測値。本数や割合を話すときは必ずここを根拠にする）
${siteCatalogStats()}

# 用語（表記・読み・意味。ルアーや釣法の説明に使う）
${glossaryForPrompt()}

# 既存の動画（${EXISTING_GUIDE}）
${others}

# 使える素材（人が用意した画像・動画・音源）
${describeAttachments([src.body, ...comments.map((c) => c.body)])}

# 素材ライブラリ（バケット内。使い回せる）
${describeLibrary(library)}

# リポジトリ内の背景素材（任意・補助用。無理に使わず page / card とトンマナが揃う場面だけ最大 1〜2 ビートまで）
${describeVideoAssets(siteVideoAssets())}

# 撮影できるページ（パス | 内容）
${catalogText}
${
  feedback
    ? `
# 前回の台本
${planForReview(feedback.plan)}

# 前回の台本への指摘（すべて反映する。指摘されていない良い部分は残す。changes には今回直した点を書く）
${feedback.notes}
`
    : ''
}`;

  // BGM は選択肢の中からだけ選ばせる
  const schema = structuredClone(writerSchema);
  const planProps = schema.properties!.plan.properties!;
  planProps.selectedBgmFile = { ...planProps.selectedBgmFile, enum: bgm.values };
  const res = await withRetry('Gemini（台本）', () =>
    gemini().models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        abortSignal: AbortSignal.timeout(callTimeoutMs(180_000)),
        responseMimeType: 'application/json',
        responseSchema: schema,
        temperature: feedback ? 0.5 : 0.8,
      },
    })
  );
  type Raw = Omit<ScriptReview, 'plan'> & {
    chosenAngle?: number;
    format?: string;
    plan: Omit<ShortVideoPlan, 'scenes' | 'hook' | 'bgm'> & { hookText: string; scenes: AiScene[]; selectedBgmFile?: string };
  };
  const raw = JSON.parse(res.text ?? '{}') as Raw;
  if (!raw.plan?.scenes?.length) throw new Error(`Gemini returned an unexpected response: ${res.text?.slice(0, 500)}`);
  const scenes = [...raw.plan.scenes].sort((x, y) => (x.sceneNumber ?? 0) - (y.sceneNumber ?? 0)).map(toScene);
  const { hookText, selectedBgmFile, ...rest } = raw.plan;
  const bgmChoice = selectedBgmFile && bgm.values.includes(selectedBgmFile) && selectedBgmFile !== 'none' ? selectedBgmFile : undefined;
  const angles = (raw.angles ?? [])
    .filter((a) => a?.hook?.trim())
    .slice(0, 4)
    .map((a, i) => ({ type: a.type ?? '', hook: a.hook, why: a.why ?? '', chosen: i + 1 === raw.chosenAngle }));
  const written: ShortVideoPlan = {
    ...rest,
    hook: hookText,
    youtubeTitle: rest.youtubeTitle?.trim() || undefined,
    commentPrompt: rest.commentPrompt?.trim() || undefined,
    searchPhrase: rest.searchPhrase?.trim() || undefined,
    bgm: bgmChoice,
    closing: fixedClosing,
    scenes,
    readings: (rest.readings ?? []).filter((r) => r.term?.trim() && r.reading?.trim()).slice(0, 20),
    format: lockedFormat ?? formatOf(raw.format).id,
  };
  // 締めのビートがページならトップ（比較・絞り込みの画面）へ。図解カード・素材や as-is は触らない
  const routed = asIs ? { plan: written } : routeCtaScene(written, SITE.ctaPage);
  return {
    angles,
    verdict: raw.verdict,
    score: Math.min(5, Math.max(1, Math.round(raw.score || 1))),
    reasons: raw.reasons ?? [],
    changes: [...(raw.changes ?? []), ...(routed.note ? [routed.note] : [])],
    problems: raw.problems ?? [],
    proposals: raw.proposals ?? [],
    plan: routed.plan,
  };
}

// ---------------------------------------------------------------------------
// 批評家

const scoresSchema = (rubric: readonly { key: string; max: number }[]): Schema => ({
  type: Type.OBJECT,
  properties: Object.fromEntries(rubric.map((r) => [r.key, { type: Type.INTEGER, description: `0〜${r.max}` }])),
  required: rubric.map((r) => r.key),
});

const critiqueSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    scores: scoresSchema(SCRIPT_RUBRIC),
    factIssues: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'データと合わない・裏付けのない記述。なければ空' },
    mustFix: { type: Type.ARRAY, items: { type: Type.STRING }, description: '直さないと投稿できない点（事実以外）。なければ空' },
    suggestions: { type: Type.ARRAY, items: { type: Type.STRING }, description: '点を上げるための具体的な書き直し案（文例つき）。3個まで' },
  },
  required: ['scores', 'factIssues', 'mustFix', 'suggestions'],
};

export async function critiqueScript(plan: ShortVideoPlan, catalogText: string, target?: IssueInput, existing?: string): Promise<ScriptCritique> {
  const others = existing ?? describeExistingVideos(await existingVideos());
  const src = target ?? { title: ISSUE_TITLE, body: ISSUE_BODY, comments: [] };
  const issue = parseVideoIssue(src.title, src.body, SITE.closings);
  const prompt = `
あなたは、ショート動画の台本を審査する厳しい編集長です。甘く採点しないでください。
平均的な台本は 60 点前後、そのまま投稿して恥ずかしくない台本だけが ${SCRIPT_PASS} 点以上です。

対象: 「${SITE.name}」（${SITE.description}）の縦型ショート動画（YouTube Shorts・TikTok・Instagram Reels）。約 20〜25 秒・${SCENE_RANGE[0]}〜${SCENE_RANGE[1]} ビートの参加・判定型構成。
視聴者: ${SITE.audience}
動画の狙い: ${issue.goal}

# 構成のルール${STRUCTURE_RULES(plan.format ?? 'compare', issue.closing ?? plan.closing)}

# 採点基準（各項目の上限まで。根拠を持って減点する）
${RUBRIC_TEXT}

# 必須ゲート（以下が欠けていたら「文章が自然」でも合格にせず、必ず mustFix に書く）
1. フックに「未解決の問い・対立・意外性」があるか（「今日は〇〇を解説します」のような説明調・挨拶は NG）
2. 各ビートで新しい情報や判定軸が増えているか（同じ主張の言い換えが続くのは NG）
3. 中盤に条件による反転・注意点（「でも〇〇な川なら逆」「ただし〜」など）と無音ブレイク（下の「### 音・間の指定」の pauseBefore）または明確な転換があるか
4. 視聴者が「自分の川はどっちか」を当てはめられる具体条件（水深・泳層・活性・時間帯・巻き方など）と、3秒で答えられる二択コメント（commentPrompt）があるか
5. 最後にサイトで絞り込む具体的な検索導線または保存理由があるか
6. サイト画面（\`sourceKind: "page"\`）が最低 1 ビート含まれているか（メインはサイトのため、全ビートが図解カード等だけになっていないか。できればトップ \`/\` の比較・絞り込み UI が自然な流れで入っているか）
7. 読み間違えやすい漢字の語（泳層・釣果・放流・魚影など）が、読みの指定なしで使われていないか（あれば mustFix に「難読語『〇〇』の読みを指定する」と書く）
8. 素材にブランドのロゴやパッケージの画像が単独で使われていないか（あれば mustFix に「素材は製品画像だけにする」と書く）
9. 本数・割合・件数が何を数えた数か分かるか、別々に数えた数を混ぜていないか（混ぜていれば factIssues か mustFix に書く）
10. 各ビートの映像（ページ・カード・素材）とナレーションの話題が合っているか（合っていなければ mustFix に書く）

# 事実の確認（最重要）
台本・フック・テロップ・タイトル・説明文に出てくるルアー名・数字・${SITE.prompt.dataFields}・本数・割合を、下の【集計データ】および【サイトのデータ】と1つずつ照合する。
一致しないもの、データにないのに断定しているもの（${SITE.prompt.unsupported}・最強・絶対釣れる などの誇張コピー）を、すべて factIssues に具体的に書く。
ただし、以下は正しいものとして扱い factIssues に入れない:
- 下の【用語】で表記を統一している語と【サイトのデータ】の表記の対応（例: 「HS」＝「ヘビーシンキング」、「F」＝「フローティング」、「S」＝「シンキング」、「SP」＝「サスペンディング」、「ABS」＝「インジェクション」）。表記の違いだけで事実誤認にしない
- ${SITE.prompt.generalFacts}のような一般的な事実のうち、動画の狙いの「根拠」（出典つき）に書かれている範囲
（誤りの例: ${SITE.prompt.factExample}）。

# 読み上げ
英字の語は、下の【用語】にあるもの・台本の「読みの指定」にあるものは正しく読まれる。それ以外の英字の語（ルアー名・型番など）は、音声合成がつづりで読むおそれがあるので speech で減点し、mustFix に「〇〇の読みを指定する」と書く。
同じ語を英字とカタカナで混ぜていたら、speech で減点する（台本の表記の話。【用語】の読みや「読みの指定」の HS=ヘビーシンキング などは読み上げのための対応表で、表記ゆれではないので減点しない）

# 用語
${glossaryForPrompt()}

# 既存の動画との重複
下の【既存の動画】のどれかと、テーマ・切り口・フックがほぼ同じなら、mustFix に「#番号 と切り口が同じ」のように書く（同じテーマでも切り口が違えばよい）

# 映像・テロップの確認
- 素材が \`card:...\` の図解カードビートは、カード自体に見出しと図解を表示するため**テロップ欄が空欄なのが正しい仕様**。空欄を理由に減点したり、テロップ補完を mustFix / suggestions に書かないこと
- 図解カード（\`card:...\`）の枚数上限は設けない（サイト画面で見づらくなる箇所は積極的に使ってよい）。同じテンプレートの連続や内容の重複だけ visual で減点する
- サイト画面（\`page\`）が 1 ビートも含まれていない場合は mustFix に書く（最低 1 ビートはサイト画面—できればトップ \`/\` の比較 UI—を自然な位置に入れる）
- \`card:data-stat\` に【集計データ】や出典のない架空の比較値（例: 飛距離=90 / アクション=80 のような印象スコア）で棒グラフを作っている場合は factIssues または mustFix に書く
- page のビートの「見せる場所」が、そのページの種類で使える見出しか（下の【見せる場所】）。使えないなら mustFix
- 話している内容と見せている映像が合っていない（例: スプーンの話題でクランクの写真を使う等）、同じ見た目が続く（例: トップページ \`/\` や同じ \`/art/...\` 素材が複数ビート並ぶ）、ビート1に動きがない、は visual で減点
- 動画全体で \`page\` / \`card\` / \`veo\` / \`/art/...\` のトンマナがチグハグになっている場合（例: \`card\` 中心の構成に脈絡なく明るい風景静止画が浮いている、\`veo\` 動画の隣に似た静止画を並べている、\`/art/...\` を多用しすぎている）は visual で減点し、\`card\` または \`page\` への統一を提案する
- 下の【リポジトリ内の背景素材】にある \`/art/...\` パスは有効なローカル素材であり、実在しない URL として減点しないこと（ただし使っていないこと自体は一切減点しない）

# 出力
- mustFix: 直さないと投稿できない点（事実以外）。なければ空
- suggestions: 点を上げるための具体的な書き直し案を3個まで（「ビート1を『〇〇』に」のように文例つき）

# 台本
${planForReview(plan)}

# 集計データ（ビルド時点の実測値）
${siteCatalogStats()}

# 見せる場所
${SITE.focusGuide.map((g) => `- ${g}`).join('\n')}

# 既存の動画
${others}

# リポジトリ内の背景素材（台本で使ってよい有効な /art/... 素材）
${describeVideoAssets(siteVideoAssets())}

# サイトのデータ（台本に出てくるルアー・ページだけ。パス | ルアー | 仕様 | サイズ | 対象魚・泳層 | タグ）
${relevantCatalog(plan, catalogText)}
`;
  const res = await withRetry('Gemini（採点）', () =>
    gemini().models.generateContent({
      model: CRITIC_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(callTimeoutMs(120_000)),
        responseMimeType: 'application/json',
        responseSchema: critiqueSchema,
        temperature: 0.2,
      },
    })
  );
  return normalizeCritique(JSON.parse(res.text ?? '{}'));
}

// ---------------------------------------------------------------------------
// 完成した動画の検査

const qaSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    scores: scoresSchema(VIDEO_RUBRIC),
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
          at: { type: Type.STRING, description: '何秒あたりか（例: 0:03）' },
          detail: { type: Type.STRING },
          fix: { type: Type.STRING, description: '台本・素材・見せる場所をどう変えれば直るか' },
        },
        required: ['severity', 'detail', 'fix'],
      },
    },
    summary: { type: Type.STRING, description: '全体の所見（1〜2文）' },
  },
  required: ['scores', 'issues', 'summary'],
};

export async function inspectVideo(videoFile: string, plan: ShortVideoPlan): Promise<VideoQa> {
  const data = (await fs.readFile(videoFile)).toString('base64');
  const prompt = `
あなたは、ショート動画を投稿前にチェックする編集者です。添付の動画（縦 9:16。確認用に縮小しています）を最初から最後まで見て、厳しく採点してください。
平均的な動画は 60 点前後、YouTube Shorts・TikTok・Instagram Reels にそのまま投稿して恥ずかしくない動画だけが ${VIDEO_PASS} 点以上です。

# この動画の設計（設計通りに見えているかも確かめる）
縦 9:16（1080×1920）の画面全体に、枠線なしで背景映像（エリアルアー図解カード・サイト画面・ぼかし背景＋浮かせたルアー写真・動画）をフルブリード表示し、文字の周囲だけ濃い角丸座布団を載せている。${SCENE_RANGE[0]}〜${SCENE_RANGE[1]}ビートのテンポよいカット構成:
- 上部（滑らかな暗色グラデーション上）: 極細プログレスバー・サイト名・フック（最後まで固定表示）
- 中央上段（フックと字幕の間の見晴らし帯）: データ図解カード（水中VS断面図・ポンドの泳層適合図・実測棒グラフ・保存用早見表）、ルアー写真（下に小さなルアー名＋スペックのピル）、またはページの見出し・主役コンテンツを見せる位置
- 中段（画面下35%より上）: ページ/画像/動画ビートでは濃い角丸座布団の要点テロップ（1行）＋読み上げ同期字幕（1〜2行）。図解カードビートではカード自体が見出しを持つため黄色テロップは意図的に省き、読み上げ同期字幕だけをすっきり表示する設計
- 画面の下35%（字幕より下）: YouTube Shorts・TikTok・Reels の UI ボタンや説明文が重なる領域のため、文字は一切置かず背景映像だけが途切れなく続く設計（下35%に文字がないこと自体は設計通りなので減点しない。そこに文字がはみ出していれば問題）
- 音声: 日本語の読み上げ（音声合成）＋${ENABLE_SE ? '場面転換の控えめな効果音（SE）' : 'BGM（場面転換の効果音 SE は意図的にオフ）'}。中盤の条件反転前には意図的な短い無音ブレイク（BGM 一時停止）が入る場合がある。BGM は読み上げに合わせて自動で音量が下がる（ダッキング）

# 採点基準
${VIDEO_RUBRIC.map((r) => `- ${r.label}（${r.max}点）: ${r.guide}`).join('\n')}

# issues
問題ごとに、何秒あたりか（at）、何が問題か（detail）、どう変えれば直るか（fix）を書く。
fix は「台本（フック・セリフ・テロップ）・素材（ページ/見づらい page の card 化/画像/動画）・見せる場所（focus / staticView）・読み方（readings）」の変更で直せる具体案を書く（サイト画面が小さい・文字が被る・情報過多で見づらいビートは、focus の微調整だけで粘らず card への差し替えを提案してよい。描画コードや CSS の変更は書かない）。
severity: high = このまま投稿できない / medium = 目立つ / low = 細かい。問題がなければ空。

# 台本（意図）
${planForReview(plan)}
`;
  const res = await withRetry('Gemini（動画の検査）', () =>
    gemini().models.generateContent({
      model: CRITIC_MODEL,
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'video/mp4', data } }, { text: prompt }] }],
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(callTimeoutMs(180_000)),
        responseMimeType: 'application/json',
        responseSchema: qaSchema,
        temperature: 0.2,
      },
    })
  );
  return normalizeQa(JSON.parse(res.text ?? '{}'));
}
