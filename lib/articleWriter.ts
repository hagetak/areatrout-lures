/**
 * 記事の自動生成（テーマ → 記事案 → 下書き）と、PR コメントでの修正に使う純粋関数。
 * AI の呼び出し・ファイルの読み書きは scripts/articles/ 側で行い、ここはテストできる部分だけを置く。
 *
 * 流れ:
 *   1. buildTopicPrompt → AI が記事案（TopicIdea[]）を返す → normalizeTopics で ArticleBrief[] に整える
 *   2. buildDraftPrompt（persona + 文体ガイド + ブリーフ + ファクトパック）→ AI が ArticleDraft を返す
 *   3. assembleArticle で frontmatter・埋め込み記法・一次体験の目印を付けた Markdown にする
 *   4. PR コメントが来たら buildRevisePrompt → AI が RevisedArticle を返す → applyRevision
 */
import { ArticleBrief, ArticleType, TITLE_MAX_LENGTH, TITLE_MIN_LENGTH, validateBrief } from './articleBrief';
import type { FactPack } from './articleFacts';
import { parseFrontmatter } from './frontmatter';
import { findSecretTerms, secretTermsInstruction } from './secretTerms';
import { ArticleStyleChoice, STRUCTURES, pickStyles, styleInstruction } from './articleTemplates';
import { SITE_NAME } from './utils';

/**
 * このサイトの説明（記事案・下書きのプロンプトに入る）。サイトごとに違うのはここと doc/writing/sites/*.md だけ。
 * 書き手と文体は doc/writing/ の共通ファイル。
 */
export const SITE_PROFILE = {
  name: SITE_NAME,
  about: 'エリアトラウト（管理釣り場）用ルアー（スプーン・クランク・ミノー・バイブ・ボトム系）のスペック比較図鑑',
  categoryExamples: 'スプーンの重さ（0.1g刻みの使い分け）・クランクの浮力（F・SS・S）・カラーの系統（金銀・派手・地味）・レンジの刻み方・フック（シングル・バーブレス）',
  ideaHints: [
    '二択比較: 定番スプーンどうし、定番クランクどうしの違い',
    '目的別: 放流直後に投げたい、重め・派手めのルアー',
    '目的別: 日中のスレた時間帯に、レンジを刻めるルアー',
    '解説: スプーンの重さの選び方（1g前後と2g台の使い分け）（#19）',
    '解説: カラーの系統とローテーションの考え方（#20）',
    'ブランドガイド: 収録の多いメーカーのラインナップの選び分け',
  ],
} as const;

/** AI に作らせる記事の種類（monthly-new は DB の追加日が要るので別に作る） */
export const WRITABLE_TYPES: readonly ArticleType[] = ['versus', 'best-for', 'category', 'brand-guide'] as const;

export const MAX_ARTICLES_PER_RUN = 10;

/** 文体の材料（doc/writing/ のファイルの中身） */
export interface WritingGuide {
  persona: string;
  style: string;
  site: string;
}

export function formatWritingGuide(g: WritingGuide): string {
  return [
    '# 書き手のペルソナ',
    g.persona.trim(),
    '# 文体ガイド',
    g.style.trim(),
    '# このサイトでの追加設定（doc/writing/sites/*.md。文体ガイドより優先）',
    g.site.trim(),
  ].join('\n\n');
}

// ---------------------------------------------------------------------------
// 1. 記事案（テーマから N 本に広げる）
// ---------------------------------------------------------------------------

export interface TopicIdea {
  slug: string;
  type: string;
  title: string;
  targetQuery: string;
  intent: string;
  lureSlugs: string[];
  brandSlug?: string;
  angle: string; // その記事ならではの切り口（ほかの案と被らない理由）
  structure?: string; // 記事の流れ（lib/articleTemplates.ts の STRUCTURES の id）
}

/** 記事の流れ（書き出し・構成・締め）付きのブリーフ。briefs.json にはこの形で書く */
export type WriterBrief = ArticleBrief & { style?: ArticleStyleChoice };

export interface ExistingArticleRef {
  slug: string;
  title: string;
  relatedLures: string[];
}

export function buildTopicPrompt(p: {
  count: number;
  theme?: string;
  catalogLines: string[];
  brandLines: string[];
  existing: ExistingArticleRef[];
  excludeSlugs?: string[];
  ideaHints?: string[];
}): string {
  const theme = (p.theme ?? '').trim();
  const lines: string[] = [];
  lines.push(`あなたは ${SITE_PROFILE.name}（${SITE_PROFILE.about}）の編集者です。`);
  lines.push(`これから書く記事の案を、ちょうど ${p.count} 本、JSON で出してください。`);
  if (theme) {
    lines.push(`\n## テーマ\n「${theme}」\nこのテーマを起点に、読者が実際に検索しそうな切り口へ広げてください。テーマそのままの記事は1本まで。残りは、関連する悩み・比較・選び方へ広げる。`);
  } else {
    lines.push('\n## テーマ\n指定なし。下のルアーデータを見て、検索されそうで、まだこのサイトにない記事を選んでください。種類が偏らないようにする。');
  }
  lines.push(`
## 記事の種類（type）
- versus: 2本のルアーの比較（lureSlugs はちょうど2件）
- best-for: 条件・目的・場面別のおすすめ（lureSlugs は3〜6件）
- category: ${SITE_PROFILE.categoryExamples}などの解説（lureSlugs は代表例を3〜6件）
- brand-guide: 1メーカーのラインナップの選び分け（brandSlug 必須、lureSlugs はそのメーカーのルアー3〜6件）

## 守ること
- lureSlugs・brandSlug は、下の一覧にある slug だけを使う（一覧にないルアーは書かない）。
- slug は英小文字・数字・ハイフンだけ（例: miu-vs-noa-spoon-weight）。既存記事・除外リストの slug と被らない。
- title は ${TITLE_MIN_LENGTH}〜${TITLE_MAX_LENGTH} 字。検索語を含め、誇張（最強・No.1・1位）は使わない。
- ${p.count} 本どうしで、扱うルアーの組み合わせ・検索語・切り口が被らないようにする。既存記事とも被らない。
- 価格・釣果（「〇〇が釣れた」）を軸にした記事は作らない（このサイトでは書けない）。
- angle には「この記事でしか言えないこと」を1文で書く。
- intent は「どんな状況の読者が、何に迷っているか」を1文で。
- structure には、その記事に合う流れを次から選ぶ。${p.count} 本で同じ流れが偏らないようにする:
${STRUCTURES.map((s) => `  - ${s.id}（${s.name}）: ${s.flow}`).join('\n')}`);
  if (p.ideaHints?.length) {
    lines.push(`\n## 参考: 以前から出ている記事のアイデア\n${p.ideaHints.map((h) => `- ${h}`).join('\n')}`);
  }
  lines.push(
    `\n## 既存の記事（被らないこと）\n${
      p.existing.length
        ? p.existing.map((a) => `- ${a.slug}: ${a.title}（ルアー: ${a.relatedLures.join(', ') || 'なし'}）`).join('\n')
        : '- なし'
    }`
  );
  if (p.excludeSlugs?.length) {
    lines.push(`\n## 除外する slug（作成中の PR がある）\n${p.excludeSlugs.map((s) => `- ${s}`).join('\n')}`);
  }
  lines.push(`\n## メーカー一覧（slug | 名前 | 国 | 価格帯 | 件数 | タグ）\n${p.brandLines.join('\n')}`);
  lines.push(`\n## ルアー一覧（slug | メーカー ルアー名 | 種類・浮力・素材 | 魚 | 仕様 | … | サイズ | 発売年 | 色数 | タグ）\n${p.catalogLines.join('\n')}`);
  return lines.join('\n');
}

const normalizeSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
    .replace(/-$/, '');

const sameSet = (a: string[], b: string[]) => {
  if (!a.length || a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
};

export interface NormalizeResult {
  briefs: WriterBrief[];
  rejected: { slug: string; reasons: string[] }[];
}

/**
 * AI が出した記事案を ArticleBrief に整え、検証・重複排除する。
 * - slug の正規化（被ったら -2, -3 を付ける）
 * - 一覧にないルアーは落とす（落とした結果、件数が足りなければ案ごと捨てる）
 * - 既存記事・同じ実行内の案と、ルアーの組み合わせが同じなら捨てる
 */
export function normalizeTopics(
  ideas: TopicIdea[],
  known: { lures: Set<string>; brands: Set<string> },
  existing: ExistingArticleRef[],
  opts: { excludeSlugs?: string[]; theme?: string; limit: number; seed?: number }
): NormalizeResult {
  const usedSlugs = new Set([...existing.map((a) => a.slug), ...(opts.excludeSlugs ?? [])]);
  const lureSets: string[][] = existing.map((a) => a.relatedLures).filter((s) => s.length > 0);
  const briefs: WriterBrief[] = [];
  const preferred: (string | undefined)[] = [];
  const rejected: NormalizeResult['rejected'] = [];

  ideas.forEach((idea, i) => {
    let slug = normalizeSlug(idea.slug || `article-${i + 1}`);
    if (!slug) slug = `article-${i + 1}`;
    const base = slug;
    for (let n = 2; usedSlugs.has(slug); n++) slug = `${base}-${n}`;

    const lureSlugs = [...new Set((idea.lureSlugs ?? []).filter((s) => known.lures.has(s)))];
    const type = (WRITABLE_TYPES as readonly string[]).includes(idea.type) ? (idea.type as ArticleType) : 'best-for';
    const brief: ArticleBrief = {
      slug,
      type,
      title: (idea.title ?? '').trim(),
      targetQuery: (idea.targetQuery ?? '').trim(),
      intent: [idea.intent, idea.angle ? `切り口: ${idea.angle}` : ''].filter(Boolean).join(' / '),
      lureSlugs: type === 'versus' ? lureSlugs.slice(0, 2) : lureSlugs.slice(0, 6),
      ...(idea.brandSlug ? { brandSlug: idea.brandSlug } : {}),
      ...(opts.theme ? { criteria: { theme: opts.theme } } : {}),
      priority: Math.max(0, 100 - i * 5),
      sources: [opts.theme ? 'manual' : 'db'],
    };

    const reasons = validateBrief(brief, known);
    if (lureSets.some((s) => sameSet(s, brief.lureSlugs))) {
      reasons.push('ルアーの組み合わせが既存の記事か、ほかの案と同じ');
    }
    if (reasons.length) {
      rejected.push({ slug, reasons });
      return;
    }
    if (briefs.length >= opts.limit) return;
    usedSlugs.add(slug);
    lureSets.push(brief.lureSlugs);
    briefs.push(brief);
    preferred.push(idea.structure);
  });
  // 流れ・書き出し・締めを、同じ実行の中でなるべく被らないように決める
  const styles = pickStyles(
    briefs.map((b, i) => ({ type: b.type, preferred: preferred[i] })),
    opts.seed ?? 0
  );
  briefs.forEach((b, i) => (b.style = styles[i]));
  return { briefs, rejected };
}

// ---------------------------------------------------------------------------
// 2. 下書き
// ---------------------------------------------------------------------------

export interface DraftSection {
  heading: string;
  body: string;
}

export interface ArticleDraft {
  title: string;
  description: string;
  intro: string; // 書き出し（見出しの前）
  sections: DraftSection[];
  faqs: { q: string; a: string }[];
  tags: string[];
  embedAfterSection: number; // 比較表・ルアーのカードを入れる位置（0 なら最初の見出しの後）
  experienceSlot: { sectionIndex: number; hint: string }; // 一次体験を足してほしい場所
}

/** 文字数の目安（#166） */
export function targetLength(type: ArticleType): { min: number; max: number } {
  if (type === 'versus') return { min: 2000, max: 3000 };
  if (type === 'best-for') return { min: 3000, max: 4500 };
  return { min: 2500, max: 4000 };
}

export const VOICE_RULES = `
## 語り口（オーナーの方針）
- 記事は全文、書き手の語り口で書く。AI の解説記事ではなく、書き手が調べて、考えて、書いた記事に読めるようにする。解説・比較・一般論の部分も、です・ます の中に「正直」「私なら」「〜なんですよね」「調べてみると〜」などの本人の声を混ぜる。
- 一般論・ウェブで調べた内容・メーカー公式の情報のまとめは書いてよい。書き手が調べた体で「調べてみると〜」「メーカーの説明では〜」「レビューを見ていると〜とよく言われます」と書く。

## 調べた記事・レビューの感想を少しだけ取り入れる
- ウェブ検索で読んだレビュー・釣行記・SNS の感想を、1記事に2〜4か所、書き手の語り口で取り入れる。形は「ほかの人はこう言っている」＋「書き手の受け止め・見立て」。
  - ○「レビューを見ていると『デッドスローでも泳ぎが破綻しにくい』という声が多くて、カップの形を見ても納得です。」
  - ○「釣行記でも、反応が落ちた時間帯にこれへ替える人が多いんですよね。私がスレた午後に1本選ぶなら、まさにそこを見ます。」
- 他人の感想や釣果を、書き手が自分で投げた・釣った体験として書かない（「デッドスローでも泳ぎが破綻しませんでした」「これで連発しました」は×）。言い換えて要約し、長い引用はしない。サイト名・人の名前・URL は本文に書かない（出典は PR 本文に残す）。

## 事実の層と声の層（いちばん大事）
- ルアーの数値・スペック（全長・自重・浮力・潜行レンジ・フック・素材・アクション・サイズ展開）と件数は「使ってよい事実」に書かれた内容だけを書く（ウェブで別の数字を見つけても、ルアーの数字はファクトパックを優先）。言い換えはしてよいが、数字を変えたり足したりしない。
- 価格（円）・ランキング（最強・No.1・1位）・「必ず釣れる」のような断定は書かない。
- データから推測できること（どんな人・どんな時間帯や釣り場に向くか、おすすめするポイント、迷う人への助言、選び方の考え方、気をつけたい点）は、遠慮せず書き手の口調で言い切ってよい。根拠になる事実を1つ添える。これが記事の中心。
- 作り話はしない。「投げた」「使った」「釣れた」「買った」「〇年使い込んだ」と体験を断定しない。釣行・釣果・釣り場の名前・その日の状況も作らない。体験として書いてよいのは、サイト設定に書かれていることだけ。
- 体験が入ると記事が良くなる場所を1か所選び、experienceSlot に「どんな体験を書くとよいか」を hint で書く（本文には書かない）。
- 「ルアーページの解説（参考）」は界隈の評判の要約として使ってよいが、数値の根拠にはしない。評判として書くときは「〜とよく言われます」「レビューでもよく挙がるのが〜」の形にする。

## 形式
- intro は書き出し2〜4文。プロフィールの範囲の軽い一言（季節・休日の朝・仕事終わりの夜にルアーケースを眺める、など）から入り、記事で何がわかるかにつなぐ。具体的な出来事（〇〇の釣り場に行った、子どもが熱を出した等）は作らない。
- sections の body は Markdown。使えるのは段落・「- 」の箇条書き・**太字**・[ルアー名](/lures/<slug>/) のリンク・### 小見出し だけ。## 見出し・表・引用（>）・番号リスト・外部リンク・埋め込み記法（::compare など）は書かない（比較表やルアーのカードはコード側で入れる）。
- 見出しの数・並べ方・書き出し・締めは「この記事の流れ」に従う（見出しは3〜7個が目安）。テンプレどおりの「導入→特徴→メリット→デメリット→まとめ」にしない。FAQ は付ける流れのときだけ faqs に2〜4個（sections には入れない）。
- tags は日本語の短い語を2〜4個（カンマを含めない）。
- description は検索結果に出る説明文。80〜120字で、誇張しない。
`;

export function buildDraftPrompt(p: {
  guide: WritingGuide;
  brief: WriterBrief;
  facts: FactPack;
  lureNotes: Record<string, string>;
  lureNames: Record<string, string>;
  feedback?: string;
}): string {
  const len = targetLength(p.brief.type);
  const notes = Object.entries(p.lureNotes)
    .map(([slug, text]) => `### ${p.lureNames[slug] ?? slug}（/lures/${slug}/）\n${text}`)
    .join('\n\n');
  return [
    `あなたは下の「書き手」本人として、${SITE_PROFILE.name} に載せる記事の下書きを書きます。`,
    formatWritingGuide(p.guide),
    VOICE_RULES,
    secretTermsInstruction(),
    `# この記事の設計図（ブリーフ）\n${JSON.stringify({ ...p.brief, style: undefined }, null, 2)}`,
    styleInstruction(p.brief.style ?? { structure: STRUCTURES[0].id, opening: 0, ending: 0 }),
    `# 文字数\n本文（intro + sections + faqs）で ${len.min}〜${len.max} 字。`,
    `# 使ってよい事実（ファクトパック。数値はここからだけ）\n${p.facts.allowedClaims.map((c) => `- ${c}`).join('\n')}`,
    p.facts.stats ? `## 集計（このサイトの収録データ）\n${JSON.stringify(p.facts.stats)}` : '',
    `# ルアーの slug と名前（リンク用）\n${Object.entries(p.lureNames)
      .map(([slug, name]) => `- ${slug}: ${name}`)
      .join('\n')}`,
    notes ? `# ルアーページの解説（参考。評判の要約として使う。数値の根拠にはしない）\n${notes}` : '',
    p.feedback ? `# 前回の下書きへの指摘（直すこと）\n${p.feedback}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** AI が本文に混ぜた、このサイトで使えない記法を落とす */
export function sanitizeBody(body: string): string {
  return body
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (/^::(compare|lure|lures)\[/.test(t)) return '';
      if (/^\|.*\|$/.test(t)) return ''; // 表
      if (/^```/.test(t)) return '';
      if (/^<!--/.test(t)) return '';
      if (/^#\s|^##\s/.test(t)) return t.replace(/^#+\s*/, '### ');
      if (/^#{4,}\s/.test(t)) return t.replace(/^#+\s*/, '### ');
      if (/^>\s?/.test(t)) return t.replace(/^>\s?/, '');
      if (/^\d+[.)]\s+/.test(t)) return t.replace(/^\d+[.)]\s+/, '- ');
      if (/^[*+]\s+/.test(t)) return t.replace(/^[*+]\s+/, '- ');
      return line;
    })
    .join('\n')
    .replace(/\[([^\]]+)\]\((?!\/(?!\/))[^)]*\)/g, '$1') // サイト内リンク以外はテキストにする
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const fmString = (s: string) => `"${oneLine(s).replace(/"/g, '”')}"`;
const fmList = (items: string[]) => `[${items.map((t) => oneLine(t).replace(/[,[\]]/g, ' ').trim()).filter(Boolean).join(', ')}]`;

export function embedFor(brief: ArticleBrief): string[] {
  const s = brief.lureSlugs;
  if (brief.type === 'versus' && s.length >= 2) return [`::compare[${s.slice(0, 2).join(',')}]`];
  if (s.length >= 2) return [`::lures[${s.slice(0, 6).join(',')}]`];
  if (s.length === 1) return [`::lure[${s[0]}]`];
  return [];
}

export const EXPERIENCE_MARKER = '<!-- 一次体験';

export function assembleArticle(p: {
  brief: ArticleBrief;
  draft: ArticleDraft;
  publishedAt: string; // YYYY-MM-DD
  model: string;
  dataVersion: string;
}): string {
  const { brief, draft } = p;
  const title = oneLine(draft.title || brief.title);
  const fm = [
    '---',
    `title: ${fmString(title)}`,
    `description: ${fmString(draft.description)}`,
    `publishedAt: ${p.publishedAt}`,
    `tags: ${fmList(draft.tags.length ? draft.tags : ['比較'])}`,
    `relatedLures: ${fmList(brief.lureSlugs)}`,
    'featured: false',
    'draft: true',
    `type: ${brief.type}`,
    `generatedBy: ${p.model}`,
    `dataVersion: ${p.dataVersion}`,
    '---',
  ].join('\n');

  const out: string[] = [fm, '', sanitizeBody(draft.intro)];
  const embeds = embedFor(brief);
  const embedAt = Math.min(Math.max(0, Math.floor(draft.embedAfterSection || 0)), Math.max(0, draft.sections.length - 1));
  const slot = draft.experienceSlot ?? { sectionIndex: 0, hint: '' };
  const slotAt = Math.min(Math.max(0, Math.floor(slot.sectionIndex || 0)), Math.max(0, draft.sections.length - 1));

  draft.sections.forEach((sec, i) => {
    out.push('', `## ${oneLine(sec.heading).replace(/^#+\s*/, '')}`, '', sanitizeBody(sec.body));
    if (i === slotAt) {
      const hint = oneLine(slot.hint || 'ここに実際に使ったときの話を足す').replace(/--/g, '-');
      out.push('', `${EXPERIENCE_MARKER}: ${hint} -->`);
    }
    if (i === embedAt && embeds.length) out.push('', ...embeds.flatMap((e, j) => (j ? ['', e] : [e])));
  });

  if (draft.faqs.length) {
    out.push('', '## よくある質問 (FAQ)');
    for (const f of draft.faqs) {
      out.push('', `### Q: ${oneLine(f.q).replace(/^Q[:：]\s*/, '')}`, '', `A: ${oneLine(f.a).replace(/^A[:：]\s*/, '')}`);
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ---------------------------------------------------------------------------
// 3. AI っぽさ・書けない表現の検出（PR 本文に警告として出す）
// ---------------------------------------------------------------------------

const AI_PHRASES = [
  'と言えるでしょう',
  '過言ではありません',
  'いかがでしたか',
  'いかがでしょうか',
  '総じて',
  '圧倒的',
  '究極の',
  '革命的',
  '至高の',
  '新次元',
  '劇的に',
  '至難の業',
  'を実現します',
  'を提供します',
  'という魅力があります',
];
const FORBIDDEN = [/\d[\d,]*\s*円/, /\$\s*\d/, /No\.?\s*1/i, /最強/, /(?<![0-9０-９])1位/, /必ず釣れ/, /絶対に釣れ/];
const FAKE_EXPERIENCE = [
  /使い込/,
  /ヶ月使っ/,
  /か月使っ/,
  /年使っ/,
  /実際に計測/,
  /計ってみ/,
  /買ってみ/,
  /投げてみ/,
  /釣れました/,
  /釣り上げ/,
  /キャッチしました/,
  /連発しました/,
  /が出ました/,
  /釣行で使っ/,
];

export interface StyleFinding {
  kind: 'ai-phrase' | 'forbidden' | 'experience' | 'secret';
  text: string;
}

export function findStyleIssues(markdown: string): StyleFinding[] {
  const { body } = parseFrontmatter(markdown);
  const found: StyleFinding[] = [];
  for (const p of AI_PHRASES) if (body.includes(p)) found.push({ kind: 'ai-phrase', text: p });
  for (const r of FORBIDDEN) {
    const m = r.exec(body);
    if (m) found.push({ kind: 'forbidden', text: m[0] });
  }
  // 書き手の名前・ブログなど（語そのものは PR 本文やログに出さない）
  if (findSecretTerms(body).length) found.push({ kind: 'secret', text: '書き手の名前・ブログなど' });
  for (const r of FAKE_EXPERIENCE) {
    const m = r.exec(body);
    if (m) found.push({ kind: 'experience', text: m[0] });
  }
  return found;
}

// ---------------------------------------------------------------------------
// 4. PR コメントでの修正
// ---------------------------------------------------------------------------

export interface RevisedArticle {
  title: string;
  description: string;
  tags: string[];
  body: string; // frontmatter を除いた本文（埋め込み記法・目印コメントを含む）
  summary: string; // 何を直したか（返信コメントに出す）
}

export function buildRevisePrompt(p: {
  guide: WritingGuide;
  article: string;
  comment: string;
  context?: string;
  allowedClaims: string[];
}): string {
  return [
    `あなたは下の「書き手」本人です。${SITE_PROFILE.name} に載せる自分の記事の下書きに、オーナー（あなた自身）がコメントを付けました。コメントに沿って記事を直してください。`,
    formatWritingGuide(p.guide),
    VOICE_RULES,
    secretTermsInstruction(),
    `# 直し方
- コメントが「指示」（短く・順番を変える・言い回しを変える等）なら、その通りに直す。指示されていない部分は、できるだけそのまま残す。
- コメントが「体験メモ・感想」なら、本人の言葉の芯を変えずに、書き手の口調で2〜5文に広げて、関係する段落に入れる。<!-- 一次体験 ... --> の目印が近くにあれば、その目印を消して置き換える。
- 体験メモに書かれていない体験は足さない（「2年」と書かれていたら2年のまま。頻度・期間・釣果・釣り場の名前を盛らない）。
- 埋め込み記法の行（::compare[...]・::lures[...] など）と、ほかの <!-- 一次体験 --> 目印は、指示がない限りそのまま残す。
- body は frontmatter（--- で囲んだ部分）を含めない本文全体を返す。## 見出しはそのまま使ってよい。
- summary には、どこをどう直したかを日本語で1〜3文で書く。`,
    p.context ? `# コメントが付いた箇所\n${p.context}` : '',
    `# オーナーのコメント\n${p.comment}`,
    p.allowedClaims.length ? `# 使ってよい事実（数値はここからだけ）\n${p.allowedClaims.map((c) => `- ${c}`).join('\n')}` : '',
    `# 今の記事（frontmatter つき）\n${p.article}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * 修正結果を元の記事に当てる。frontmatter は title・description・tags だけを差し替え、
 * draft・publishedAt・relatedLures などはそのまま残す（公開の判断は人がする）。
 */
export function applyRevision(original: string, rev: RevisedArticle): string {
  const text = original.replace(/\r\n?/g, '\n');
  const end = text.indexOf('\n---', 4);
  if (!text.startsWith('---\n') || end < 0) throw new Error('記事の frontmatter が見つかりません');
  const fmLines = text.slice(4, end).split('\n');
  const replace = (key: string, value: string) => {
    const i = fmLines.findIndex((l) => l.startsWith(`${key}:`));
    if (i >= 0) fmLines[i] = `${key}: ${value}`;
    else fmLines.push(`${key}: ${value}`);
  };
  if (rev.title?.trim()) replace('title', fmString(rev.title));
  if (rev.description?.trim()) replace('description', fmString(rev.description));
  if (rev.tags?.length) replace('tags', fmList(rev.tags));

  const body = rev.body
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!body) throw new Error('修正後の本文が空です');
  return ['---', ...fmLines, '---', '', body, ''].join('\n');
}

/** 埋め込み記法の行を取り出す（修正で消えていないかの確認用） */
export function embedLines(markdown: string): string[] {
  return markdown
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^::(compare|lure|lures)\[/.test(l));
}

// ---------------------------------------------------------------------------
// 5. PR コメント（/publish）での公開状態への切り替え
// ---------------------------------------------------------------------------

/** PR コメントが公開コマンド（/publish）かどうかを判定する */
export function isPublishCommand(comment: string): boolean {
  return /^\/publish(?:\s|$)/.test(comment.trim());
}

export interface PublishResult {
  markdown: string;
  changed: boolean;
  wasDraft: boolean;
  removedExperienceMarkers: number;
}

const EXPERIENCE_COMMENT_RE = /<!--\s*一次体験[\s\S]*?-->/g;

/**
 * 下書き記事を公開状態（draft: false）に切り替える。
 * - frontmatter の draft を false にし、reviewedAt を設定する（元が下書きなら publishedAt も当日へ更新）
 * - 本文に残っている `<!-- 一次体験 ... -->` 目印コメントを取り除く
 */
export function publishArticle(original: string, opts: { date: string }): PublishResult {
  const text = original.replace(/\r\n?/g, '\n');
  const end = text.indexOf('\n---', 4);
  if (!text.startsWith('---\n') || end < 0) throw new Error('記事の frontmatter が見つかりません');

  const fmLines = text.slice(4, end).split('\n');
  const wasDraft = fmLines.some((l) => /^draft:\s*true\s*$/.test(l));
  const replace = (key: string, value: string) => {
    const i = fmLines.findIndex((l) => l.startsWith(`${key}:`));
    if (i >= 0) fmLines[i] = `${key}: ${value}`;
    else fmLines.push(`${key}: ${value}`);
  };

  replace('draft', 'false');
  if (wasDraft && fmLines.some((l) => l.startsWith('publishedAt:'))) {
    replace('publishedAt', opts.date);
  }
  replace('reviewedAt', opts.date);

  const rawBody = text.slice(end + 4).replace(/^\n+/, '');
  const matches = rawBody.match(EXPERIENCE_COMMENT_RE);
  const removedExperienceMarkers = matches ? matches.length : 0;
  const body = rawBody
    .replace(EXPERIENCE_COMMENT_RE, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!body) throw new Error('本文が空です');

  const markdown = ['---', ...fmLines, '---', '', body, ''].join('\n');
  return {
    markdown,
    changed: markdown !== text,
    wasDraft,
    removedExperienceMarkers,
  };
}
