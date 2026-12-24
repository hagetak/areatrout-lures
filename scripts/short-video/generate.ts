/**
 * Issue からショート動画を作る。.github/workflows/video-generate.yml から実行する。
 * 仕組みは doc/short-video.md。
 *
 * 1. 台本: 構成作家（AI）が書く → 批評家（別の AI）が採点基準と事実で採点 → 合格するまで書き直す（最大 3 回）
 *    - 書き直しても基準に遠いときは、`/video`（review）では作らずに Issue で相談する
 *    - 「この台本のまま作る」なら書き直さない（採点は参考としてコメントに付ける）
 * 2. 動画: 素材（エリアルアー図解カード・ページ・画像・Veo）→ ビートごとの音声（SSML＋無音ブレイク）→ 合成（フルブリード＋ダッキング＋-14 LUFS）
 * 3. 検査: Gemini が完成した動画そのものを見て採点 → 重大な問題があれば指摘を台本に反映して1回だけ作り直す（良い方のラウンドを採用）
 *    - それでも不合格なら「下書き」として出す（投稿しないよう Issue に明記し、ラベルで区別する）
 *
 * 出力（.tmp-video/）: 動画（*.mp4）、Issue に投稿するコメント（comment.md）、結果（outcome.json）
 *
 * 動作確認（GCP 不要。AI・音声・Veo・検査の代わりに固定の台本・無音・テスト映像を使う）:
 *   pnpm build && (cd out && python3 -m http.server 3000 &)
 *   VIDEO_FIXTURE=true pnpm exec tsx scripts/short-video/generate.ts
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { getAllLures } from '../../lib/data';
import {
  applyUserScript,
  bodyScriptMarker,
  buildReadings,
  cardEscalationFeedback,
  checkPlanLength,
  checkPreGenerationGates,
  critiquePassed,
  critiqueToFeedback,
  decide,
  DISCUSS_MAX_SCORE,
  discussionComment,
  fillScrollOffsets,
  GlossaryTerm,
  isBetterQa,
  narrationOf,
  onlyCommands,
  parseReadings,
  parseVideoIssue,
  qaPassed,
  qaToFeedback,
  QualityReport,
  readCheckedPlan,
  resultComment,
  sanitizeScenes,
  scoreToFive,
  SCRIPT_RUBRIC,
  ScriptReview,
  shouldRebuildForQa,
  ShortVideoPlan,
  sitePageIssues,
  unreadWords,
  VideoQa,
  VideoRunRecord,
  nextVideoStatus,
  readVideoStatus,
  videoStatusBlock,
} from '../../lib/shortVideo';
import { remainingMs, setRunBudget } from '../../lib/retry';
import {
  COMMAND,
  DISCUSS_BELOW,
  FIXTURE,
  GCS_BUCKET,
  GDRIVE_FOLDER,
  ISSUE_BODY,
  ISSUE_BODY_RAW,
  ISSUE_NUMBER,
  ISSUE_TITLE,
  MAX_SCRIPT_ROUNDS,
  MAX_VEO,
  MAX_VIDEO_ROUNDS,
  MODE,
  PARTS_DIR,
  PROJECT_ID,
  RUN_BUDGET_MIN,
  RUN_URL,
  SITE,
  siteCatalog,
  videoAssetByPath,
  WORK_DIR,
} from './config';
import { closingOf, critiqueScript, glossary, inspectVideo, readComments, writeScript } from './ai';
import { LibraryItem, listLibrary, uploadGs } from './gcp';
import { prepareBgm, prepareSources, reuseCachedVeo, veoLibraryName } from './media';
import { buildNarration } from './audio';
import { createCardRenderer } from './cards';
import { composeVideo, makeQaProxy, renderSceneClip } from './render';

const issue = parseVideoIssue(ISSUE_TITLE, ISSUE_BODY, SITE.closings);
const asIs = issue.asIs || COMMAND === 'as-is';
/** AI の台本に、人の指定を反映する（as-is なら書いた台本すべて。そうでなくても BGM の指定は優先する） */
const planOf = (review: ScriptReview): ShortVideoPlan => {
  const plan = asIs ? applyUserScript(review.plan, issue.script) : review.plan;
  return issue.script.bgm ? { ...plan, bgm: issue.script.bgm } : plan;
};

function fixtureReview(validPaths: Set<string>): ScriptReview {
  const lurePath = validPaths.has('/lures/valkein-hi-burst/')
    ? '/lures/valkein-hi-burst/'
    : ([...validPaths].find((p) => p.startsWith('/lures/') && p !== '/lures/') ?? '/');
  const images = getAllLures().map((l) => l.image).filter((x): x is string => Boolean(x));
  const plan: ShortVideoPlan = {
    title: '動作確認用',
    hook: '同じクランク、FとSSどっち？',
    youtubeTitle: 'エリアクランクのFとSSの違い｜使い分け',
    format: 'compare',
    scenes: [
      {
        source: {
          kind: 'card',
          card: {
            template: 'vs-depth',
            title: '同じ30mmでも泳ぐ層が違う',
            leftLabel: 'フローティング (F)',
            leftShape: 'crank',
            leftSub: '止めると浮く・上層',
            leftBuoyancy: 'floating',
            leftSpec: '30mm / 2.5g',
            leftDepth: '表層〜0.6m',
            ...(images[0] && images[1] ? { leftImage: images[0] } : {}),
            rightLabel: 'スローシンキング (SS)',
            rightShape: 'crank',
            rightSub: '止めてもレンジ維持',
            rightBuoyancy: 'slow-sinking',
            rightSpec: '30mm / 2.8g',
            rightDepth: '中層〜ボトム',
            ...(images[0] && images[1] ? { rightImage: images[1] } : {}),
            highlight: 'both',
          },
        },
        line: '同じクランクでも浮力で通せる泳層が変わります。',
        se: 'impact',
      },
      {
        source: {
          kind: 'card',
          card: {
            template: 'data-stat',
            title: '掲載ルアーの種別',
            bigNumber: '40%',
            bigLabel: 'スプーンが最多、クランクも充実',
            bars: [
              { label: 'スプーン', value: 23, display: '23本 (40%)', accent: true },
              { label: 'クランク', value: 16, display: '16本 (28%)' },
              { label: 'ミノー', value: 9, display: '9本 (16%)' },
            ],
            footnote: `${SITE.name} 動作確認データ`,
          },
        },
        line: '朝はスプーン、反応が落ちたらクランクが定番です。',
        se: 'click',
      },
      {
        source: { kind: 'media', url: '/art/common/area-vertical-9x16.webp' },
        ...(images[0] ? { overlay: images[0] } : {}),
        line: 'ローテーションの次の一本も、図鑑なら比べやすいです。',
        telop: '次の一本を比較',
      },
      {
        source: { kind: 'page', path: lurePath },
        line: '詳細ページならウエイト展開とフックを一気に確認。',
        telop: 'ウエイト展開を確認',
        focus: 'サイズ・ウエイト展開',
      },
      {
        source: {
          kind: 'card',
          card: {
            template: 'range-fit',
            title: '水深1.2mのポンド × クランク30F',
            fieldLabel: 'スレた午後のポンド',
            waterDepthCm: 120,
            activity: 'low',
            lureLabel: 'クランク 30F',
            shape: 'crank',
            lengthMm: 30,
            weightG: 2.5,
            buoyancy: 'floating',
            depthMinCm: 10,
            depthMaxCm: 50,
            note: '魚が沈んだ午後は、F だと上を通り過ぎやすい',
          },
        },
        line: 'でも魚が沈んだ午後なら、Fは上を通り過ぎがち。',
        se: 'whoosh',
        pauseBefore: 0.28,
      },
      {
        source: {
          kind: 'card',
          card: {
            template: 'summary-table',
            title: '保存用：クランクの浮力の使い分け',
            rows: [
              { condition: '放流直後・上ずった魚', pick: 'F（表層〜上層）', note: '早めに通す' },
              { condition: '通常・中層の魚', pick: 'F の MR / SS', note: 'デッドスロー' },
              { condition: 'スレた午後・沈んだ魚', pick: 'SS / S', note: 'カウントダウン' },
            ],
            searchHint: `${SITE.name} クランク SS`,
          },
        },
        line: `保存して、${SITE.cta}。`,
        se: 'decide',
      },
    ],
    caption: `同じクランク、FとSSどっちを選ぶ？${SITE.cta}。`,
    hashtags: ['#エリアトラウト', '#管理釣り場', '#動作確認'],
    commentPrompt: 'クランクはF派？SS派？よく行く釣り場の水深も教えてください',
    searchPhrase: `${SITE.name} クランク SS`,
    // 動作確認でも、実際のプリセット曲（assets/bgm/）でミックスまで試す
    bgm: SITE.bgmPresets[0]?.file ?? 'fixture:bgm',
  };
  return { verdict: 'go', score: 3, reasons: ['動作確認'], changes: [], problems: [], proposals: [], plan };
}

interface Built {
  outPath: string;
  total: number;
  plan: ShortVideoPlan;
  /** この動画で新しく生成した Veo の本数 */
  newVeo: number;
  /** 使った BGM（曲名 / 作曲者（ファイル名）） */
  bgm?: string;
  /** 素材ライブラリから使った素材・新しく保存した素材 */
  assets: string[];
}

/** 台本から動画を1本作る。素材・音声は caches で使い回す（作り直しで同じものを取得・生成しない） */
async function buildVideo(
  draft: ShortVideoPlan,
  round: number,
  ctx: {
    validPaths: Set<string>;
    library: LibraryItem[];
    notes: string[];
    media: Map<string, string>;
    voice: Map<string, string>;
    veoGenerated: Set<string>;
    /** Issue・コメントの「読み: A=B」 */
    issueReadings: GlossaryTerm[];
  }
): Promise<Built> {
  const { notes } = ctx;
  const reused = reuseCachedVeo(draft.scenes, ctx.library, notes);
  const repeat = reused.filter((s) => s.source.kind === 'veo' && ctx.veoGenerated.has(s.source.prompt)).length;
  const sanitized = sanitizeScenes(reused, {
    validPaths: ctx.validPaths,
    maxVeo: Math.max(0, MAX_VEO - ctx.veoGenerated.size) + repeat,
    bucket: GCS_BUCKET,
    allowUrl: FIXTURE ? (u) => u.startsWith('fixture:') : undefined,
  });
  notes.push(...sanitized.notes);
  const plan: ShortVideoPlan = { ...draft, scenes: fillScrollOffsets(sanitized.scenes) };
  if (plan.scenes.length === 0) throw new Error('ビートがありません（ナレーションのある行が必要です）');
  const lengthIssues = checkPlanLength(plan, closingOf(issue.closing)?.text);
  if (lengthIssues.length > 0) notes.push(`尺・構成の目安から外れています（${lengthIssues.join(' / ')}）`);
  const gateIssues = checkPreGenerationGates(plan, { readings: [...glossary(), ...ctx.issueReadings, ...(plan.readings ?? [])] });
  if (gateIssues.length > 0) notes.push(`動画にする前のチェックで指摘があります（${gateIssues.join(' / ')}）`);

  console.log(`  素材を用意しています（${round} 本目）`);
  const before = new Set(ctx.veoGenerated);
  const sources = await prepareSources(plan, notes, ctx.media);
  for (const s of plan.scenes) if (s.source.kind === 'veo') ctx.veoGenerated.add(s.source.prompt);
  const newVeo = [...ctx.veoGenerated].filter((p) => !before.has(p)).length;
  const bgm = await prepareBgm(plan, notes);
  const labels = new Map(ctx.library.map((l) => [l.url, l.label]));
  const assets = plan.scenes.flatMap((s) => {
    if (s.source.kind === 'media' && s.source.url.startsWith('gs://')) return [`${s.source.url}（${labels.get(s.source.url) ?? '素材'}）`];
    if (s.source.kind === 'media' && s.source.url.startsWith('/art/')) {
      const meta = videoAssetByPath(s.source.url);
      return [`${s.source.url}（${meta?.title ?? 'リポジトリ内素材'}）`];
    }
    if (s.source.kind === 'veo' && GCS_BUCKET) return [`gs://${GCS_BUCKET}/${veoLibraryName(s.source.prompt)}（新規に生成して保存: ${s.source.description ?? s.source.prompt}）`];
    return [];
  });

  console.log('  ナレーションを作っています（ビートごと）');
  const audioPath = path.join(PARTS_DIR, `narration-${round}.wav`);
  // 読み: サイトの用語集 → 台本ごとの指定（AI がコメントから拾ったもの）→ Issue・コメントの「読み: A=B」の順に優先
  const readings = buildReadings([...glossary(), ...(plan.readings ?? []), ...ctx.issueReadings]);
  const unread = [...new Set(plan.scenes.flatMap((s) => unreadWords(s.line, readings)))];
  if (unread.length > 0) {
    notes.push(
      `読みが未登録の英字があります: ${unread.join('、')}（つづりで読まれるおそれがあります。Issue 本文かコメントに「読み: ${unread[0]}=〇〇」のように書くか、よく使う語なら data/video-glossary.json に足してください）`
    );
  }
  const { spans, total, silenceBreaks, seEvents } = await buildNarration(plan.scenes, audioPath, ctx.voice, readings);
  console.log(`  ${total.toFixed(1)} 秒 / ${narrationOf(plan).length} 文字 / 区間 ${spans.map(([a, b]) => `${a}-${b}`).join(', ')}`);
  if (total >= 30) notes.push(`長さが ${total.toFixed(1)} 秒で、30 秒を超えています`);

  console.log('  合成しています');
  const clips: string[] = [];
  const cardRenderer = createCardRenderer();
  try {
    for (const [i, src] of sources.entries()) {
      const clip = path.join(PARTS_DIR, `clip-${round}-${i}.mp4`);
      await renderSceneClip(src, spans[i][1] - spans[i][0], clip, cardRenderer);
      clips.push(clip);
    }
  } finally {
    await cardRenderer.close();
  }
  const outPath = path.join(PARTS_DIR, `video-${round}.mp4`);
  await composeVideo({
    plan,
    clips,
    spans,
    lureCaptions: sources.map((s) => s.caption),
    round,
    audioPath,
    bgmPath: bgm?.file,
    silenceBreaks,
    seEvents,
    total,
    outPath,
  });
  return { outPath, total, plan, newVeo, bgm: bgm?.label, assets: [...new Set(assets)] };
}

/** Issue 本文の一番上の「現状」を書き出す（ワークフローが本文のその部分だけを差し替える） */
async function writeStatus(run: Omit<VideoRunRecord, 'at' | 'mode' | 'runUrl'>) {
  const status = nextVideoStatus(
    readVideoStatus(ISSUE_BODY_RAW),
    { at: new Date().toISOString(), mode: MODE, ...(RUN_URL.startsWith('http') ? { runUrl: RUN_URL } : {}), ...run },
    PROJECT_ID || undefined
  );
  await fs.writeFile(path.join(WORK_DIR, 'status.md'), videoStatusBlock(status));
}

async function main() {
  await fs.rm(WORK_DIR, { recursive: true, force: true });
  await fs.mkdir(PARTS_DIR, { recursive: true });
  if (!FIXTURE && !PROJECT_ID) throw new Error('GCP_PROJECT_ID が未設定です');
  setRunBudget(RUN_BUDGET_MIN);

  const catalog = siteCatalog();
  const library = FIXTURE ? [] : await listLibrary();
  const quality: QualityReport = { script: [], video: [], passed: false };
  console.log(`mode=${MODE} / Veo の新規生成 ${MAX_VEO} 本まで / command=${COMMAND} / asIs=${asIs} / ライブラリ ${library.length} 件`);

  // --- 1. 台本（書く → 採点 → 書き直す）
  const preNotes: string[] = [];
  const comments = FIXTURE ? [] : await readComments();
  const issueReadings = parseReadings([ISSUE_BODY, ...comments.filter((c) => c.author !== 'github-actions[bot]').map((c) => c.body)]);
  const requiredClosing = closingOf(issue.closing)?.text;
  const stored = FIXTURE ? undefined : readCheckedPlan(ISSUE_BODY);
  const checked =
    stored &&
    (asIs ||
      (onlyCommands(comments) &&
        checkPlanLength(stored.plan, requiredClosing).length === 0 &&
        sitePageIssues(stored.plan).length === 0 &&
        checkPreGenerationGates(stored.plan, { readings: [...glossary(), ...issueReadings, ...(stored.plan.readings ?? [])] }).length === 0))
      ? stored
      : undefined;
  if (stored && !checked) console.log('  チェック済みの台本はありますが、コメントの指示・前回の結果・尺の指摘があるため、書き直します');
  console.log(checked ? `[1/3] 提案の段階でチェック済みの台本（${checked.critique.total}/100）を使います` : '[1/3] 台本を作っています');
  let review: ScriptReview = FIXTURE
    ? fixtureReview(catalog.validPaths)
    : checked
      ? { verdict: 'go', score: scoreToFive(checked.critique.total), reasons: [], changes: [], problems: [], proposals: [], plan: checked.plan }
      : await writeScript({ catalogText: catalog.text, library });
  let plan = planOf(review);
  if (checked) {
    quality.script.push(checked.critique);
    preNotes.push(`提案の段階でチェック済みの台本（${checked.critique.total}/100）をそのまま使いました（台本の書き直し・採点は省略）`);
  }
  if (!FIXTURE && !checked) {
    for (let round = 1; ; round++) {
      const crit = await critiqueScript(plan, catalog.text);
      quality.script.push(crit);
      const gateIssues = checkPreGenerationGates(plan, { readings: [...glossary(), ...issueReadings, ...(plan.readings ?? [])] });
      const structuralIssues = asIs ? [] : [...checkPlanLength(plan, requiredClosing), ...sitePageIssues(plan), ...gateIssues];
      console.log(`  台本 ${round} 回目: ${crit.total}/100 事実の指摘 ${crit.factIssues.length} 件 / 必須の修正 ${crit.mustFix.length + structuralIssues.length} 件`);
      if (asIs || critiquePassed(crit, structuralIssues) || round >= MAX_SCRIPT_ROUNDS) break;
      const prevChanges = review.changes;
      review = await writeScript({ catalogText: catalog.text, library, feedback: { plan, notes: critiqueToFeedback(crit, structuralIssues) } });
      review = { ...review, changes: [...new Set([...prevChanges, ...review.changes])] };
      plan = planOf(review);
    }
    const last = quality.script[quality.script.length - 1];
    review = { ...review, score: scoreToFive(last.total) };
    if (!asIs && COMMAND === 'review' && last.total < DISCUSS_BELOW) {
      const weak = SCRIPT_RUBRIC.filter((r) => last.scores[r.key] < r.max * 0.6).map((r) => `${r.label}が弱い（${last.scores[r.key]}/${r.max}）`);
      review = {
        ...review,
        verdict: 'discuss',
        score: Math.min(review.score, DISCUSS_MAX_SCORE),
        problems: review.problems.length ? review.problems : [...last.factIssues, ...last.mustFix, ...weak],
        proposals: review.proposals.length ? review.proposals : last.suggestions,
      };
    }
  }
  const decision = decide(review, COMMAND, issue.asIs);
  console.log(`  → ${decision.why}`);
  if (!decision.render) {
    await fs.writeFile(path.join(WORK_DIR, 'comment.md'), `${discussionComment(review, quality)}\n\n${bodyScriptMarker(ISSUE_BODY)}`);
    await fs.writeFile(path.join(WORK_DIR, 'outcome.json'), JSON.stringify({ rendered: false, passed: false, score: review.score }));
    await writeStatus({ result: 'discuss', scriptScore: quality.script[quality.script.length - 1]?.total });
    return;
  }

  // --- 2・3. 動画（作る → 検査 → 指摘を反映して作り直す）
  console.log('[2/3] 動画を作っています');
  const ctx = {
    validPaths: catalog.validPaths,
    library,
    notes: [] as string[],
    media: new Map<string, string>(),
    voice: new Map<string, string>(),
    veoGenerated: new Set<string>(),
    issueReadings,
  };
  let built: Built | undefined;
  let newVeo = 0;
  let best: { built: Built; qa: VideoQa; review: ScriptReview; notes: string[]; round: number; scriptIdx: number; videoIdx: number } | undefined;
  let lastRound = 0;
  for (let round = 1; ; round++) {
    lastRound = round;
    ctx.notes = [...preNotes];
    built = await buildVideo(plan, round, ctx);
    newVeo += built.newVeo;
    if (FIXTURE) break;

    console.log(`[3/3] 完成した動画を検査しています（${round} 本目）`);
    const proxy = path.join(PARTS_DIR, `qa-${round}.mp4`);
    await makeQaProxy(built.outPath, proxy);
    const qa = await inspectVideo(proxy, built.plan);
    const videoIdx = quality.video.push(qa) - 1;
    const scriptIdx = quality.script.length - 1;
    if (!best || isBetterQa(qa, best.qa)) {
      best = { built, qa, review, notes: [...ctx.notes], round, scriptIdx, videoIdx };
    }
    console.log(`  動画 ${round} 本目: ${qa.total}/100 重大な問題 ${qa.issues.filter((i) => i.severity === 'high').length} 件`);
    // 作り直すのは、重大な問題があるとき、または不合格かつサイト画面の視認性・映像評価が低いとき（まだ時間に余裕がある場合のみ）
    const rebuildDecision = shouldRebuildForQa(qa, built.plan);
    if (qaPassed(qa) || asIs || round >= MAX_VIDEO_ROUNDS || !rebuildDecision.rebuild) break;
    if (remainingMs() < 8 * 60_000) {
      preNotes.push(`検査で作り直し条件（${rebuildDecision.reason ?? '品質未達'}）に該当しましたが、時間の予算が残り少ないため作り直しませんでした`);
      ctx.notes.push(preNotes[preNotes.length - 1]);
      if (best && best.round === round) best.notes = [...ctx.notes];
      break;
    }

    const prevChanges = review.changes;
    const lenFeedback = [...checkPlanLength(built.plan, requiredClosing), ...sitePageIssues(built.plan)];
    const cardHint = cardEscalationFeedback(qa, built.plan);
    if (rebuildDecision.escalateToCard) {
      console.log(`  → ${rebuildDecision.reason}（見づらい page を card へ切替）`);
    }
    const notes = [
      qaToFeedback(qa),
      ...(cardHint ? [cardHint] : []),
      ...(lenFeedback.length ? [`尺・構成のルール違反も同時に直すこと:\n${lenFeedback.map((s) => `- ${s}`).join('\n')}`] : []),
    ].join('\n\n');
    review = await writeScript({ catalogText: catalog.text, library, feedback: { plan: built.plan, notes } });
    plan = review.plan;
    const rewrittenCrit = await critiqueScript(plan, catalog.text);
    quality.script.push(rewrittenCrit);
    review = { ...review, score: scoreToFive(rewrittenCrit.total), changes: [...new Set([...prevChanges, ...review.changes])] };
  }

  if (best && best.round < lastRound) {
    built = best.built;
    review = best.review;
    ctx.notes = [
      ...best.notes,
      `作り直し後の動画より ${best.round} 本目の評価が高かったため（${best.qa.total}/100）、${best.round} 本目を採用しました`,
    ];
    quality.adoptedVideoIndex = best.videoIdx;
    if (best.scriptIdx >= 0) quality.adoptedScriptIndex = best.scriptIdx;
  }

  const lastScript = quality.script[quality.adoptedScriptIndex ?? quality.script.length - 1];
  const lastVideo = quality.video[quality.adoptedVideoIndex ?? quality.video.length - 1];
  const scriptOk = FIXTURE || asIs || (lastScript ? critiquePassed(lastScript, [...checkPlanLength(built.plan, requiredClosing), ...sitePageIssues(built.plan)]) : false);
  const videoOk = FIXTURE || (lastVideo ? qaPassed(lastVideo) : false);
  quality.passed = scriptOk && videoOk;

  if (built.plan.scenes.some((s) => s.source.kind === 'veo' || (s.source.kind === 'media' && s.source.url.includes('/broll/veo-')))) {
    ctx.notes.push('AI 生成の映像（Veo）を含みます。投稿するときは、各アプリの「AI 生成コンテンツ」の表示（YouTube の「改変または合成されたコンテンツ」など）の要否を確認してください');
  }

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  // Issue 番号を先頭に置き、Drive・Finder・Cloud Storage で同じ Issue の動画が並ぶようにする（例: issue-140-20261222-110000-slide.mp4）
  const fileName = `issue-${ISSUE_NUMBER}-${stamp}-${MODE}${quality.passed ? '' : '-draft'}.mp4`;
  const outPath = path.join(WORK_DIR, fileName);
  await fs.copyFile(built.outPath, outPath);

  // Google Drive へのコピーは、この後のワークフローのステップが行う（Drive の鍵をこのスクリプトに渡さない）
  const driveFolder = FIXTURE ? '' : GDRIVE_FOLDER;
  let storagePath: string | undefined;
  if (GCS_BUCKET && !FIXTURE) {
    try {
      storagePath = await uploadGs(outPath, `shorts/${fileName}`, 'video/mp4');
    } catch (e) {
      ctx.notes.push(`Cloud Storage への保存に失敗しました（${(e as Error).message}）。動画は Artifacts からダウンロードしてください`);
    }
  }

  await fs.writeFile(
    path.join(WORK_DIR, 'comment.md'),
    resultComment({
      review,
      decision,
      plan: built.plan,
      mode: MODE,
      durationSec: built.total,
      veoClips: newVeo,
      notes: ctx.notes,
      runUrl: RUN_URL,
      storagePath,
      driveFolder: driveFolder || undefined,
      quality,
      bgm: built.bgm,
      assets: built.assets,
    }) + `\n\n${bodyScriptMarker(ISSUE_BODY)}`
  );
  await fs.writeFile(
    path.join(WORK_DIR, 'outcome.json'),
    JSON.stringify({ rendered: true, passed: quality.passed, file: fileName, score: review.score, newVeo })
  );
  await writeStatus({
    result: quality.passed ? 'done' : 'draft',
    scriptScore: lastScript?.total,
    videoScore: lastVideo?.total,
    durationSec: built.total,
    veoClips: newVeo,
    storagePath,
    driveFolder: driveFolder || undefined,
    file: fileName,
  });
  console.log(`完了: ${outPath}（${quality.passed ? '品質基準を満たしました' : '下書き: 品質基準に届いていません'}）`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
