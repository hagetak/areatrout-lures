import path from 'node:path';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  anglesSection,
  applyUserScript,
  BgmPreset,
  bodyScriptMarker,
  buildReadings,
  cardEscalationFeedback,
  checkPlanLength,
  critiquePassed,
  critiqueToFeedback,
  decide,
  describeExistingVideos,
  describeVideoAssets,
  detectRepeatedVisibilityIssues,
  discussionComment,
  displayWidth,
  embedCheckedPlan,
  extractScriptFromComment,
  fillScrollOffsets,
  findAttachmentUrls,
  findDuplicate,
  findFormat,
  hasSitePage,
  isAllowedMediaUrl,
  isBetterQa,
  narrationOf,
  normalizeCritique,
  normalizePath,
  normalizeQa,
  onlyCommands,
  parseCardDataJson,
  parseClosingChoice,
  parsePlaceCell,
  parseReadings,
  parseSourceCell,
  parseVideoCommand,
  parseVideoIssue,
  parseVisualCell,
  planToIssueScript,
  proposalIssue,
  nextVideoStatus,
  readVideoStatus,
  stripVideoStatus,
  storageLinks,
  upsertVideoStatus,
  videoStatusBlock,
  qaPassed,
  qualitySection,
  readCheckedPlan,
  relevantCatalog,
  resolveBgmChoice,
  resultComment,
  routeCtaScene,
  sanitizeCardSpec,
  sanitizeScenes,
  scoreToFive,
  scriptSection,
  ScriptReview,
  shouldRebuildForQa,
  ShortVideoPlan,
  sitePageIssues,
  sourceToCell,
  splitCaptions,
  splitDiscussion,
  splitSpan,
  summarizeExistingVideo,
  textSimilarity,
  toSpeech,
  toSsml,
  unreadWords,
  VIDEO_FORMATS,
  wrapTelop,
  checkPreGenerationGates,
  checkDifficultWordReadings,
  checkAssetUsage,
  checkDataStatNumberFields,
  checkVisualNarrationMatch,
  isForbiddenSoloAsset,
  type GlossaryTerm,
  DIFFICULT_READING_WORDS,
  unreadDifficultWords,
} from './shortVideo';

const ATTACH = 'https://github.com/user-attachments/assets/0f1e2d3c-1111-2222-3333-444455556666';

const plan: ShortVideoPlan = {
  title: 't',
  hook: 'AIのフック',
  scenes: [
    { source: { kind: 'veo', prompt: 'misty stream' }, line: 'AIの一文目。', telop: 'AI1' },
    { source: { kind: 'page', path: '/lures/valkein-hi-burst/' }, line: 'AIの二文目。' },
  ],
  caption: 'c',
  hashtags: ['#a', 'b'],
};
const review = (over: Partial<ScriptReview>): ScriptReview => ({
  verdict: 'go',
  score: 4,
  reasons: [],
  changes: [],
  problems: [],
  proposals: [],
  plan,
  ...over,
});

const ISSUE = `## 動画の狙い
エリア初心者に、1.6gスプーンが定番な理由を伝える

## 台本（任意）
<!-- 書かなければ AI が考えます -->
### フック
迷ったら50mmのS
### シーン
| 素材 | ナレーション | テロップ | 見せる場所 |
|---|---|---|---|
| veo: calm trout pond at dawn | 迷ったらハイバースト1.6。 | 定番1.6g | |
| ![stream](${ATTACH}) | 強い流れでも飛び出しにくい。 | | |
| /lures/valkein-hi-burst | 自重1.6gで放流に強い。 | 26mm / 1.6g | 700px |
|  | 比較はエリアトラウトルアー図鑑で。 | | |
### BGM
${ATTACH}

## オプション
- [x] この台本のまま作る（AI に編集させない）
`;

describe('shortVideo', () => {
  test('parseVideoCommand', () => {
    assert.equal(parseVideoCommand('/video'), 'review');
    assert.equal(parseVideoCommand('  /video go\nよろしく'), 'go');
    assert.equal(parseVideoCommand('/Video AS-IS'), 'as-is');
    assert.equal(parseVideoCommand('/video please'), undefined);
    assert.equal(parseVideoCommand('今度 /video する'), undefined);
    assert.equal(parseVideoCommand('・ビート2は画像に\n・まとめて\n\n/video go'), 'go', 'command on the last line');
    assert.equal(parseVideoCommand('/video\n直して\n/video as-is'), 'as-is', 'the last command wins');
    assert.equal(parseVideoCommand('`/video go` って書けばいい？'), undefined, 'a mention inside a sentence is not a command');
    assert.equal(parseVideoCommand('/videos'), undefined);
  });

  test('parseSourceCell understands pages, attachments, buckets, cards and veo', () => {
    assert.deepEqual(parseSourceCell('/lures/valkein-hi-burst'), { kind: 'page', path: '/lures/valkein-hi-burst/' });
    assert.deepEqual(parseSourceCell('https://areatrout.jp/brands/smith/'), { kind: 'page', path: '/brands/smith/' });
    assert.deepEqual(parseSourceCell(`![a](${ATTACH})`), { kind: 'media', url: ATTACH });
    assert.deepEqual(parseSourceCell(`<img width="300" src="${ATTACH}" alt="x">`), { kind: 'media', url: ATTACH });
    assert.deepEqual(parseSourceCell('/images/lures/forest-miu.jpg'), { kind: 'media', url: '/images/lures/forest-miu.jpg' });
    assert.deepEqual(parseSourceCell('gs://b/assets/stream.mp4'), { kind: 'media', url: 'gs://b/assets/stream.mp4' });
    assert.deepEqual(parseSourceCell('Veo： slow motion river'), { kind: 'veo', prompt: 'slow motion river' });
    assert.equal(parseSourceCell(''), undefined);
  });

  test('isAllowedMediaUrl accepts only issue attachments, site lure/brand images, and the configured bucket', () => {
    assert.equal(isAllowedMediaUrl(ATTACH), true);
    assert.equal(isAllowedMediaUrl('https://user-images.githubusercontent.com/1/abc.png'), true);
    assert.equal(isAllowedMediaUrl('https://example.com/a.mp4'), false);
    assert.equal(isAllowedMediaUrl('/images/lures/a-b.webp'), true);
    assert.equal(isAllowedMediaUrl('/images/lures/../../secret.png'), false);
    assert.equal(isAllowedMediaUrl('/images/other/a.png'), false);
    assert.equal(isAllowedMediaUrl('gs://b/assets/a.mp4'), false, 'no bucket configured');
    assert.equal(isAllowedMediaUrl('gs://b/assets/a.mp4', 'b'), true);
    assert.equal(isAllowedMediaUrl('gs://other/a.mp4', 'b'), false);
    assert.deepEqual(findAttachmentUrls(`見て ${ATTACH} と ![x](${ATTACH})`), [ATTACH]);
  });

  test('parseVideoIssue reads goal, the scene table, BGM and the as-is checkbox', () => {
    const p = parseVideoIssue('ハイバースト', ISSUE);
    assert.equal(p.goal, 'エリア初心者に、1.6gスプーンが定番な理由を伝える');
    assert.equal(p.script.hook, '迷ったら50mmのS');
    assert.equal(p.script.bgm, ATTACH);
    assert.equal(p.asIs, true);
    assert.deepEqual(p.script.scenes, [
      { source: { kind: 'veo', prompt: 'calm trout pond at dawn' }, overlay: undefined, line: '迷ったらハイバースト1.6。', telop: '定番1.6g', focus: undefined, scrollY: undefined },
      { source: { kind: 'media', url: ATTACH }, overlay: undefined, line: '強い流れでも飛び出しにくい。', telop: undefined, focus: undefined, scrollY: undefined },
      { source: { kind: 'page', path: '/lures/valkein-hi-burst/' }, overlay: undefined, line: '自重1.6gで放流に強い。', telop: '26mm / 1.6g', focus: undefined, scrollY: 700 },
      { source: undefined, overlay: undefined, line: '比較はエリアトラウトルアー図鑑で。', telop: undefined, focus: undefined, scrollY: undefined },
    ]);
  });

  test('the blank issue template means "no script yet"', () => {
    const tpl = fs.readFileSync('.github/ISSUE_TEMPLATE/short-video.md', 'utf8').replace(/^---[\s\S]*?---\n/, '');
    const p = parseVideoIssue('[動画] テスト', tpl);
    assert.deepEqual(p.script, { format: undefined, hook: undefined, scenes: undefined, bgm: undefined });
    assert.equal(p.asIs, false);
    assert.equal(parseVideoIssue('[動画] テスト', tpl, [{ id: 'search', text: 'x' }, { id: 'catch', text: 'y' }]).closing, undefined);
    const free = parseVideoIssue('スプーンとクランクの比較', 'スプーンとクランクの違いを比較したい');
    assert.equal(free.goal, 'スプーンとクランクの違いを比較したい');
  });

  test('sanitizeScenes replaces unknown pages, foreign media and Veo over the limit', () => {
    const scenes = [
      { source: { kind: 'veo' as const, prompt: 'a' }, line: '1' },
      { source: { kind: 'veo' as const, prompt: 'b' }, line: '2' },
      { source: { kind: 'page' as const, path: '/nope' }, line: '3' },
      { source: { kind: 'media' as const, url: 'https://example.com/x.mp4' }, line: '4' },
      { source: { kind: 'media' as const, url: ATTACH }, line: '5' },
      { source: { kind: 'page' as const, path: '/lures/valkein-hi-burst' }, line: ' ' },
    ];
    const r = sanitizeScenes(scenes, { validPaths: new Set(['/', '/lures/valkein-hi-burst/']), maxVeo: 1 });
    assert.deepEqual(r.scenes.map((s) => s.source.kind), ['veo', 'page', 'page', 'page', 'media']);
    assert.equal(r.notes.length, 3);
    const none = sanitizeScenes(scenes.slice(0, 1), { validPaths: new Set(['/']), maxVeo: 0 });
    assert.deepEqual(none.scenes[0].source, { kind: 'page', path: '/' });
    assert.match(none.notes[0], /video-veo/);
  });

  test('decide: discuss only when the score stays low; as-is and go always render', () => {
    assert.equal(decide(review({ verdict: 'discuss', score: 2 }), 'review', false).render, false);
    assert.equal(decide(review({ verdict: 'discuss', score: 3 }), 'review', false).render, true);
    assert.equal(decide(review({ verdict: 'improved', score: 4 }), 'review', false).render, true);
    assert.equal(decide(review({ verdict: 'discuss', score: 1 }), 'go', false).render, true);
    const asIs = decide(review({ verdict: 'discuss', score: 1 }), 'review', true);
    assert.deepEqual([asIs.render, asIs.keptAsIs], [true, true]);
    assert.equal(decide(review({ verdict: 'discuss', score: 1 }), 'as-is', false).keptAsIs, true);
  });

  test('applyUserScript keeps what the user wrote and fills only the blanks', () => {
    const merged = applyUserScript(plan, parseVideoIssue('t', ISSUE).script);
    assert.equal(merged.hook, '迷ったら50mmのS');
    assert.equal(merged.scenes.length, 4);
    assert.equal(merged.scenes[0].line, '迷ったらハイバースト1.6。');
    assert.equal(merged.scenes[1].telop, undefined, 'a line written by the user is not given an AI telop');
    assert.deepEqual(merged.scenes[3].source, { kind: 'page', path: '/' }, 'no AI beat 4 → top page');
    const partial = applyUserScript(plan, { scenes: [{ line: '人の一文' }] });
    assert.deepEqual(partial.scenes, [{ source: plan.scenes[0].source, line: '人の一文', telop: undefined, scrollY: undefined, focus: undefined, overlay: undefined }]);
    assert.deepEqual(applyUserScript(plan, {}).scenes, plan.scenes);
    assert.equal(narrationOf(plan), 'AIの一文目。AIの二文目。');
  });

  test('checkPlanLength enforces 5-8 beats, 95-140 chars in total, 8-28 per beat and short telops', () => {
    const line = (n: number) => 'あ'.repeat(n);
    const ok = { scenes: [20, 20, 20, 20, 20, 15].map((n) => ({ source: { kind: 'page' as const, path: '/' }, line: line(n), telop: '短いテロップ' })) };
    assert.deepEqual(checkPlanLength(ok), []);
    assert.equal(checkPlanLength({ scenes: ok.scenes.slice(0, 4) }).length > 0, true);
    const long = { scenes: ok.scenes.map((s) => ({ ...s, line: line(29) })) };
    assert.ok(checkPlanLength(long).some((m) => m.includes('合計')));
    assert.ok(checkPlanLength(long).some((m) => m.includes('ビート1のナレーション')));
    const telop = { scenes: ok.scenes.map((s, i) => (i === 2 ? { ...s, telop: 'あ'.repeat(16) } : s)) };
    assert.deepEqual(checkPlanLength(telop), ['ビート3のテロップが 16 文字（15 文字以内にする）']);
  });

  test('checkPlanLength checks that the last beat ends with the chosen closing line when specified', () => {
    const base = [20, 20, 20, 20, 20].map(() => ({ source: { kind: 'page' as const, path: '/' }, line: 'あ'.repeat(20), telop: 't' }));
    const closing = '次の1本が見つかる、エリアトラウトルアー図鑑';
    const ok = { scenes: [...base, { source: { kind: 'page' as const, path: '/' }, line: `まとめ。${closing}`, telop: 't' }] };
    assert.deepEqual(checkPlanLength(ok, closing), []);
    const missing = { scenes: [...base, { source: { kind: 'page' as const, path: '/' }, line: 'い'.repeat(20), telop: 't' }] };
    assert.ok(checkPlanLength(missing, closing).some((m) => m.includes('締めの一文')));
  });

  test('parseClosingChoice reads the checked closing line (by text or id); comments and unchecked lines are ignored', () => {
    const closings = [
      { id: 'search', text: '続きは『エリアトラウトルアー図鑑』で検索' },
      { id: 'catch', text: '次の1本が見つかる、エリアトラウトルアー図鑑' },
    ];
    assert.equal(parseClosingChoice('- [ ] 締めを「続きは『エリアトラウトルアー図鑑』で検索」にする\n- [x] 締めを「次の1本が見つかる、エリアトラウトルアー図鑑」にする', closings), 'catch');
    assert.equal(parseClosingChoice('- [X] 締め: search', closings), 'search');
    assert.equal(parseClosingChoice('<!-- - [x] 締め: catch -->\n- [ ] 締め: search', closings), undefined);
    assert.equal(parseVideoIssue('t', '## 動画の狙い\nあ\n## オプション\n- [x] 締め: catch', closings).closing, 'catch');
  });

  test('formats: every format has 6 beat roles ending with search/prompt, supports legacy aliases, and round-trips through the issue script', () => {
    assert.equal(VIDEO_FORMATS.length, 5);
    for (const f of VIDEO_FORMATS) {
      assert.equal(f.roles.length, 6, f.id);
      assert.match(f.roles[5], /検索導線/, f.id);
    }
    assert.equal(findFormat('二択判定')?.id, 'compare');
    assert.equal(findFormat('比較')?.id, 'compare');
    assert.equal(findFormat('1製品深掘り')?.id, 'caution');
    assert.equal(findFormat('pick')?.id, 'caution');
    assert.equal(findFormat('データ分布')?.id, 'data');
    assert.equal(findFormat('河川規模・レンジ判定')?.id, 'field');
    assert.equal(findFormat('レンジ判定')?.id, 'field');
    assert.equal(findFormat('よくわからない'), undefined);
    const p = { title: 't', hook: 'h', caption: '', hashtags: [], format: 'trouble' as const, scenes: [{ source: { kind: 'page' as const, path: '/' }, line: 'a' }] };
    const parsed = parseVideoIssue('t', `## 動画の狙い\nx\n\n${planToIssueScript(p)}`);
    assert.equal(parsed.script.format, 'trouble');
    assert.equal(applyUserScript({ ...p, format: 'compare' }, parsed.script).format, 'trouble');
  });

  test('sanitizeScenes validates se types and clamps pauseBefore, and resultComment surfaces commentPrompt', () => {
    const r = sanitizeScenes(
      [
        { source: { kind: 'page', path: '/' }, line: '一', se: 'impact', pauseBefore: 0.02 },
        { source: { kind: 'page', path: '/' }, line: '二', se: 'whoosh', pauseBefore: 2.5 },
        { source: { kind: 'page', path: '/' }, line: '三', se: 'unknown' as never, pauseBefore: -1 },
      ],
      { validPaths: new Set(['/']), maxVeo: 0 }
    );
    assert.deepEqual(
      r.scenes.map((s) => [s.se, s.pauseBefore]),
      [
        ['impact', undefined],
        ['whoosh', 0.4],
        [undefined, undefined],
      ]
    );
    const md = resultComment({
      review: review({}),
      decision: decide(review({}), 'review', false),
      plan: { ...plan, commentPrompt: 'あなたはスプーン派？クランク派？', searchPhrase: 'エリアトラウトルアー図鑑 スプーン 1.0g' },
      mode: 'slide',
      durationSec: 22,
      veoClips: 0,
      notes: [],
      runUrl: 'u',
    });
    assert.match(md, /固定コメント案（二択）[\s\S]*あなたはスプーン派？クランク派？/);
  });

  test('routeCtaScene sends the closing page beat to the top page, leaving cards/media/top alone', () => {
    const scene = (p: string) => ({ source: { kind: 'page' as const, path: p }, line: 'x', focus: '基本スペック', scrollY: 200 });
    const base = { title: 't', hook: 'h', caption: '', hashtags: [] };
    const routed = routeCtaScene({ ...base, scenes: [scene('/lures/a/'), scene('/lures/b/')] }, { path: '/', focus: '件のエリアルアーが見つかりました' });
    assert.deepEqual(routed.plan.scenes[1].source, { kind: 'page', path: '/' });
    assert.equal(routed.plan.scenes[1].focus, '件のエリアルアーが見つかりました');
    assert.ok(routed.note);
    const alreadyTop = routeCtaScene({ ...base, scenes: [scene('/')] }, { path: '/', focus: '件のエリアルアーが見つかりました' });
    assert.equal(alreadyTop.note, undefined);
  });

  test('fillScrollOffsets continues down the same page and resets on a new one', () => {
    const page = (p: string, scrollY?: number) => ({ source: { kind: 'page' as const, path: p }, scrollY });
    const filled = fillScrollOffsets([page('/a/'), page('/a/'), page('/a/', 1200), page('/a/'), page('/b/'), { source: { kind: 'veo' as const, prompt: 'x' }, scrollY: undefined }]);
    assert.deepEqual(filled.map((s) => s.scrollY), [0, 350, 1200, 1550, 0, undefined]);
  });

  test('static place annotations round-trip through issue script and disable auto scroll offset', () => {
    assert.deepEqual(parsePlaceCell('固定'), { pan: false });
    assert.deepEqual(parsePlaceCell('0（固定）'), { scrollY: 0, pan: false });
    assert.deepEqual(parsePlaceCell('基本スペック（固定）'), { focus: '基本スペック', pan: false });
    const staticPlan: ShortVideoPlan = {
      ...plan,
      scenes: [
        { source: { kind: 'page', path: '/lures/x/' }, scrollY: 0, pan: false, line: '一' },
        { source: { kind: 'page', path: '/lures/x/' }, focus: '基本スペック', pan: false, line: '二' },
        { source: { kind: 'page', path: '/lures/x/' }, line: '三' },
      ],
    };
    const roundTripped = parseVideoIssue('t', planToIssueScript(staticPlan)).script.scenes!;
    assert.equal(roundTripped[0].pan, false);
    assert.equal(roundTripped[0].scrollY, 0);
    assert.equal(roundTripped[1].focus, '基本スペック');
    assert.equal(roundTripped[1].pan, false);
    assert.equal(roundTripped[2].pan, undefined);

    const staticInput: ShortVideoPlan['scenes'] = [
      { source: { kind: 'page', path: '/lures/x/' }, line: '一' },
      { source: { kind: 'page', path: '/lures/x/' }, pan: false, line: '二' },
    ];
    const filled = fillScrollOffsets(staticInput);
    assert.equal(filled[1].scrollY, 0);
    assert.equal(filled[1].pan, false);
  });

  test('splitSpan divides a span by text length', () => {
    assert.deepEqual(splitSpan(['a', 'b'], 2, 4), [[2, 3], [3, 4]]);
    assert.deepEqual(splitSpan(['ああ', 'あ'], 0, 9), [[0, 6], [6, 9]]);
  });

  test('parseVisualCell / parsePlaceCell read overlays, headings and pixel offsets', () => {
    assert.deepEqual(parseVisualCell(`veo: misty stream + ![g](${ATTACH})`), { source: { kind: 'veo', prompt: 'misty stream' }, overlay: ATTACH });
    assert.deepEqual(parseVisualCell('/lures/a/'), { source: { kind: 'page', path: '/lures/a/' } });
    assert.deepEqual(parseVisualCell('veo: a + b scene'), { source: { kind: 'veo', prompt: 'a + b scene' } }, '"+" inside a prompt is not an overlay');
    assert.deepEqual(parsePlaceCell('700'), { scrollY: 700 });
    assert.deepEqual(parsePlaceCell('350px'), { scrollY: 350 });
    assert.deepEqual(parsePlaceCell('基本スペック'), { focus: '基本スペック' });
    assert.deepEqual(parsePlaceCell('サイズ・ウエイト展開 + 200'), { focus: 'サイズ・ウエイト展開', scrollY: 200 });
    assert.deepEqual(parsePlaceCell(''), {});
  });

  test('sanitizeScenes drops overlays that are not allowed and focus on non-page scenes', () => {
    const r = sanitizeScenes(
      [
        { source: { kind: 'media', url: ATTACH }, overlay: 'https://example.com/x.png', line: '1', focus: 'x' },
        { source: { kind: 'media', url: ATTACH }, overlay: '/images/lures/a.jpg', line: '2' },
        { source: { kind: 'page', path: '/' }, overlay: '/images/lures/a.jpg', line: '3', focus: ' 基本スペック ' },
      ],
      { validPaths: new Set(['/']), maxVeo: 0 }
    );
    assert.deepEqual(r.scenes.map((s) => [s.overlay, s.focus]), [[undefined, undefined], ['/images/lures/a.jpg', undefined], [undefined, '基本スペック']]);
    assert.equal(r.notes.length, 2);
  });

  test('critique and QA are clamped to the rubric and gate on facts / severe issues', () => {
    const c = normalizeCritique({ scores: { hook: 99, payoff: 15, facts: 20, pacing: 10, speech: 10, visual: 15, text: 10 } as never, factIssues: [], mustFix: [], suggestions: ['s'] });
    assert.equal(c.scores.hook, 20);
    assert.equal(c.total, 100);
    assert.equal(critiquePassed(c, []), true);
    assert.equal(critiquePassed({ ...c, factIssues: ['ハイバースト 1.6g は 28mm ではない'] }, []), false);
    assert.equal(critiquePassed(c, ['ビート数が 3']), false);
    assert.equal(critiquePassed(normalizeCritique({ scores: { hook: 10 } as never }), []), false);
    assert.match(critiqueToFeedback(normalizeCritique({ scores: { hook: 5 } as never, factIssues: ['数字が違う'] }), []), /事実の誤り[\s\S]*数字が違う[\s\S]*つかみ/);

    const q = normalizeQa({ scores: { opening: 20, readability: 20, sync: 15, visual: 20, audio: 15, overall: 10 } as never, issues: [], summary: 'ok' });
    assert.equal(qaPassed(q), true);
    assert.equal(qaPassed({ ...q, issues: [{ severity: 'high', detail: '字幕が下に被る', fix: '位置' }] }), false);
    assert.equal(qaPassed(normalizeQa({ scores: { opening: 10 } as never })), false);
    assert.deepEqual([scoreToFive(95), scoreToFive(41), scoreToFive(5)], [5, 2, 1]);
  });

  test('isBetterQa ranks passing > fewer high issues > higher total, and qualitySection shows adopted round', () => {
    const mk = (total: number, high: number) =>
      normalizeQa({
        scores: {
          opening: Math.min(20, total),
          readability: Math.min(20, Math.max(0, total - 20)),
          sync: Math.min(15, Math.max(0, total - 40)),
          visual: Math.min(20, Math.max(0, total - 55)),
          audio: Math.min(15, Math.max(0, total - 75)),
          overall: Math.min(10, Math.max(0, total - 90)),
        },
        issues: Array.from({ length: high }, (_, i) => ({ severity: 'high' as const, detail: `h${i}`, fix: 'f' })),
        summary: `sum-${total}`,
      });
    assert.equal(isBetterQa(mk(76, 0), mk(85, 1)), true, 'passing beats failing even with lower total');
    assert.equal(isBetterQa(mk(68, 1), mk(74, 2)), true, 'fewer high issues beats higher total');
    assert.equal(isBetterQa(mk(76, 1), mk(64, 1)), true, 'higher total wins on tie');
    assert.equal(isBetterQa(mk(64, 1), mk(76, 1)), false);

    const md = qualitySection({
      script: [],
      video: [mk(76, 1), mk(64, 1)],
      adoptedVideoIndex: 0,
      passed: false,
    }).join('\n');
    assert.match(md, /\*\*76 \/ 100\*\*.*76 → 64.*1 本目を採用/);
    assert.match(md, /sum-76/);
  });

  test('toSpeech rewrites lure units/symbols and kanji ranges; toSsml escapes XML and inserts pauses', () => {
    assert.equal(toSpeech('50mm・4.5g、潜行0.3〜0.8m、水深60cm、比率22%'), '50ミリ・4点5グラム、潜行0点3から0点8メートル、水深60センチ、比率22パーセント');
    assert.equal(toSpeech('三〜五グラムの定番'), '三から五グラムの定番');
    const readings = buildReadings([
      { term: 'HS', reading: 'ヘビーシンキング' },
      { term: 'areatrout.jp', reading: 'エリアトラウト・ドット・ジェイピー' },
    ]);
    assert.equal(toSpeech('50mmのHSは『areatrout.jp』で検索', readings), '50ミリのヘビーシンキングはエリアトラウト・ドット・ジェイピーで検索');
    assert.deepEqual(unreadWords('HSとUNKNOWNを比較', readings), ['UNKNOWN']);
    assert.deepEqual(parseReadings(['読み: D-CONTACT=ディーコンタクト、HS→ヘビーシンキング']), [
      { term: 'D-CONTACT', reading: 'ディーコンタクト' },
      { term: 'HS', reading: 'ヘビーシンキング' },
    ]);
    const ssml = toSsml('A&Bは<速い>、だから強い。次へ！');
    assert.equal(ssml, '<speak>A&amp;Bは&lt;速い&gt;、<break time="110ms"/>だから強い。<break time="220ms"/>次へ！</speak>');
  });

  test('splitDiscussion reads comments in order: latest video → instructions after it (PR 87)', () => {
    const body = '## 狙い\nx\n\n## 台本\n### フック\n本文のフック';
    const made = (hook: string, at: string, issueBody = body) => ({
      author: 'github-actions[bot]',
      createdAt: at,
      body:
        resultComment({
          review: review({}),
          decision: decide(review({}), 'review', false),
          plan: { ...plan, hook, scenes: [{ source: { kind: 'page', path: '/' }, line: '一文。' }] },
          mode: 'slide',
          durationSec: 24,
          veoClips: 0,
          notes: ['お知らせ'],
          runUrl: 'u',
        }) + `\n\n${bodyScriptMarker(issueBody)}`,
    });
    const human = (b: string, at: string) => ({ author: 'hagetak', body: b, createdAt: at });
    const comments = [
      human('ビート4は / にして', '2026-01-01T00:00:00Z'),
      made('1回目', '2026-01-02T00:00:00Z'),
      human('/video', '2026-01-02T01:00:00Z'),
      { author: 'github-actions[bot]', body: '⚠️ ショート動画の作成に失敗しました。', createdAt: '2026-01-02T02:00:00Z' },
      made('2回目', '2026-01-03T00:00:00Z'),
      human('フックを短く\n/video go', '2026-01-04T00:00:00Z'),
    ];
    const t = splitDiscussion([...comments].reverse(), body);
    assert.match(t.latestScript ?? '', /2回目/, 'the latest video is the base');
    assert.equal(parseVideoIssue('t', t.latestScript ?? '').script.hook, '2回目', 'the writer can parse it back');
    assert.deepEqual(t.newInstructions.map((c) => c.body), ['フックを短く'], 'commands are dropped; only comments after the latest video');
    assert.deepEqual(t.earlierInstructions.map((c) => c.body), ['ビート4は / にして']);
    assert.match(t.latestReview ?? '', /お知らせ/);
    assert.doesNotMatch(t.latestReview ?? '', /### 台本|video-body-script/, 'no script or marker in the review');

    // 作った後に本文の台本が手で直されたら、本文が土台
    assert.equal(splitDiscussion(comments, body.replace('本文のフック', '手で直したフック')).latestScript, undefined);
    // 印のない古いコメントは、コメントの台本を土台にする
    assert.match(splitDiscussion([made('古い', '2026-01-01T00:00:00Z')].map((c) => ({ ...c, body: c.body.replace(/<!-- video-body-script.*-->/, '') })), 'changed').latestScript ?? '', /古い/);
    // まだ作っていなければ、人のコメントはすべて今回の指示
    assert.deepEqual(splitDiscussion([human('a', '1'), human('/video', '2')], body), { newInstructions: [human('a', '1')], earlierInstructions: [] });
  });

  test('embedCheckedPlan / readCheckedPlan / onlyCommands / anglesSection', () => {
    const crit = normalizeCritique({ scores: { hook: 18, payoff: 14, facts: 20, pacing: 9, speech: 9, visual: 14, text: 9 } as never });
    const body = `${planToIssueScript(plan)}\n\n${embedCheckedPlan(plan, crit)}`;
    assert.ok(scriptSection(body)?.startsWith('## 台本'));
    assert.equal(readCheckedPlan(body)?.critique.total, crit.total);
    assert.equal(readCheckedPlan(body.replace('AIのフック', '手で直した')), undefined);
    assert.equal(onlyCommands([{ body: '/video' }, { body: '/video go\n' }]), true);
    assert.equal(onlyCommands([{ body: '直して\n/video' }]), false);
    assert.match(anglesSection([{ type: '二択判定', hook: 'h', why: 'w', chosen: true }]).join('\n'), /✅ \*\*二択判定\*\*/);
    assert.deepEqual(anglesSection(undefined), []);
  });

  test('area-lure card templates sanitize, clamp bounds, reject untrusted images, infer templates, and round-trip', () => {
    const vs = sanitizeCardSpec({
      template: 'vs-depth',
      title: '同じ50mmでも泳ぐ層が違う',
      leftLabel: 'シンキング (S)',
      leftBuoyancy: 'sinking',
      leftSpec: '50mm / 3.5g',
      leftDepth: '0.4〜0.8m',
      leftImage: '/images/lures/forest-miu.jpg',
      rightLabel: 'ヘビー (HS)',
      rightBuoyancy: 'ヘビーシンキング',
      rightSpec: '50mm / 4.5g',
      rightImage: 'https://evil.example.com/a.jpg',
    });
    assert.deepEqual(vs, {
      template: 'vs-depth',
      title: '同じ50mmでも泳ぐ層が違う',
      leftLabel: 'シンキング (S)',
      leftBuoyancy: 'sinking',
      leftSpec: '50mm / 3.5g',
      leftDepth: '0.4〜0.8m',
      leftImage: '/images/lures/forest-miu.jpg',
      rightLabel: 'ヘビー (HS)',
      rightBuoyancy: 'heavy-sinking',
      rightSpec: '50mm / 4.5g',
    });

    const stream = sanitizeCardSpec({
      template: 'range-fit',
      fieldLabel: 'スレた午後のポンド',
      waterDepthCm: 999,
      activity: 'スレ',
      lureLabel: '1.0g スプーン',
      shape: 'スプーン',
      weightG: 1.04,
      buoyancy: 'S',
      depthMinCm: 40,
      depthMaxCm: 90,
    });
    assert.equal(stream?.template, 'range-fit');
    if (stream?.template === 'range-fit') {
      assert.equal(stream.waterDepthCm, 400);
      assert.equal(stream.activity, 'low');
      assert.equal(stream.shape, 'spoon');
      assert.equal(stream.weightG, 1);
      assert.equal(stream.lengthMm, undefined);
      assert.equal(stream.buoyancy, 'sinking');
    }

    // 旧テンプレート名（渓流版の stream-fit / streamLabel）も range-fit として受ける
    const legacy = sanitizeCardSpec({ template: 'stream-fit', streamLabel: 'ポンド', waterDepthCm: 120, lureLabel: 'クランク SS', weightG: 2.8, buoyancy: 'SS', depthMinCm: 40, depthMaxCm: 90 });
    assert.equal(legacy?.template, 'range-fit');
    if (legacy?.template === 'range-fit') {
      assert.equal(legacy.fieldLabel, 'ポンド');
      assert.equal(legacy.buoyancy, 'slow-sinking');
      assert.equal(legacy.activity, 'normal');
    }

    const stat = sanitizeCardSpec({
      template: 'data-stat',
      title: '掲載ルアーの浮力比率',
      bigNumber: '60%',
      bigLabel: 'シンキングが定番',
      bars: [
        { label: 'シンキング', value: 125, display: '125本 (60%)', accent: true },
        { label: 'ヘビーシンキング', value: 46, display: '46本 (22%)' },
      ],
    });
    assert.equal(stat?.template, 'data-stat');

    const tbl = sanitizeCardSpec({
      template: 'summary-table',
      title: '保存用早見表',
      rows: [
        { condition: '放流直後', pick: '2g前後の派手色' },
        { condition: 'スレた午後', pick: '1g以下の地味色' },
      ],
      searchHint: 'エリアトラウトルアー図鑑 スプーン 1.0g',
    });
    assert.equal(tbl?.template, 'summary-table');

    assert.equal(sanitizeCardSpec({ template: 'data-stat', title: 'x', bigNumber: '1', bigLabel: 'b', bars: [{ label: 'only1', value: 1, display: '1' }] }), undefined);

    const cardPlan: ShortVideoPlan = {
      ...plan,
      scenes: [
        { source: { kind: 'card', card: vs! }, line: '浮力比較。' },
        { source: { kind: 'card', card: stream! }, line: '泳層適合。' },
        { source: { kind: 'card', card: stat! }, line: '分布。' },
        { source: { kind: 'card', card: tbl! }, line: 'まとめ。' },
      ],
    };
    const roundTripped = parseVideoIssue('t', planToIssueScript(cardPlan)).script.scenes!;
    assert.deepEqual(roundTripped.map((s) => s.source), cardPlan.scenes.map((s) => s.source));
    assert.match(sourceToCell({ kind: 'card', card: vs! }), /^card:vs-depth \{/);

    // 不正なカードは sanitizeScenes でトップページにフォールバック
    const bad = sanitizeScenes(
      [{ source: { kind: 'card', card: { template: 'vs-depth', leftLabel: '', rightLabel: '', leftBuoyancy: 'sinking', rightBuoyancy: 'floating' } }, line: 'x' }],
      { validPaths: new Set(['/']), maxVeo: 0 }
    );
    assert.deepEqual(bad.scenes[0].source, { kind: 'page', path: '/' });
    assert.equal(bad.notes.length, 1);

    // relevantCatalog は vs-depth 内の画像パスも拾う
    const catalog = '/lures/forest-miu/ | Forest ミュー | S・メタル | 1.5g | 製品画像: /images/lures/forest-miu.jpg';
    assert.match(relevantCatalog({ ...plan, hook: 'x', caption: '', scenes: [{ source: { kind: 'card', card: vs! }, line: '比較' }] }, catalog), /forest-miu/);

    // parseCardDataJson: コードフェンス・接頭辞・template省略・日本語浮力を含むパース
    const fromJson = parseCardDataJson(
      'vs-depth',
      '```json\n{"title":"浮力比較","leftLabel":"F","leftBuoyancy":"フローティング","rightLabel":"HS","rightBuoyancy":"ヘビー"}\n```'
    );
    assert.deepEqual(fromJson, {
      template: 'vs-depth',
      title: '浮力比較',
      leftLabel: 'F',
      leftBuoyancy: 'floating',
      rightLabel: 'HS',
      rightBuoyancy: 'heavy-sinking',
    });
    const prefixed = parseCardDataJson(
      'none',
      'card:summary-table {"title":"早見表","rows":[{"condition":"放流直後","pick":"2g"},{"condition":"スレ","pick":"1g"}]}'
    );
    assert.equal(prefixed?.template, 'summary-table');
    const inferred = parseCardDataJson(
      undefined,
      '{"fieldLabel":"ポンド","waterDepthCm":80,"activity":"通常","lureLabel":"30SS","lengthMm":30,"weightG":2.8,"buoyancy":"スローシンキング","depthMinCm":30,"depthMaxCm":70}'
    );
    assert.equal(inferred?.template, 'range-fit');
    assert.equal(parseCardDataJson('none', '{"title":"x"}'), undefined);
    assert.equal(parseCardDataJson('range-fit', 'not json'), undefined);
  });

  test('resultComment marks a draft when quality did not pass', () => {
    const common = { review: review({}), decision: decide(review({}), 'review', false), plan, mode: 'slide' as const, durationSec: 24, veoClips: 0, notes: [], runUrl: 'u' };
    const qa = normalizeQa({ scores: { opening: 5 } as never, issues: [{ severity: 'high', detail: 'd', fix: 'f' }], summary: 's' });
    const draft = resultComment({ ...common, quality: { script: [], video: [qa], passed: false } });
    assert.match(draft, /下書き/);
    assert.match(draft, /投稿しないでください/);
    const ok = resultComment({ ...common, quality: { script: [], video: [normalizeQa({ scores: { opening: 20, readability: 20, sync: 15, visual: 20, audio: 15, overall: 10 } as never })], passed: true } });
    assert.doesNotMatch(ok, /下書き/);
  });

  test('resolveBgmChoice accepts preset files, titles, URLs and "none"', () => {
    const presets: BgmPreset[] = [
      { file: 'harvest.mp3', title: 'Harvest', artist: 'PeriTune', mood: '' },
      { file: 'noraneko.mp3', title: '野良猫は宇宙を目指した', artist: 'しゃろう', mood: '' },
    ];
    assert.deepEqual(resolveBgmChoice('noraneko.mp3', presets), { kind: 'preset', preset: presets[1] });
    assert.deepEqual(resolveBgmChoice('assets/bgm/noraneko.mp3', presets), { kind: 'preset', preset: presets[1] });
    assert.deepEqual(resolveBgmChoice('Harvest', presets), { kind: 'preset', preset: presets[0] }, 'by title');
    assert.deepEqual(resolveBgmChoice(`![bgm](${ATTACH})`, presets), { kind: 'url', url: ATTACH });
    assert.equal(resolveBgmChoice('なし', presets), null);
    assert.equal(resolveBgmChoice('unknown.mp3', presets), undefined);
    assert.equal(resolveBgmChoice('', presets), undefined);
  });

  test('parseVideoIssue reads "BGM: xxx" anywhere in the body', () => {
    assert.equal(parseVideoIssue('t', '## 動画の狙い\nスプーンの紹介\nBGM: harvest.mp3').script.bgm, 'harvest.mp3');
    assert.equal(parseVideoIssue('t', '## 台本\n### BGM\nBGM: Harvest').script.bgm, 'Harvest');
    assert.equal(parseVideoIssue('t', '## 動画の狙い\nx\n<!-- BGM: harvest.mp3 -->').script.bgm, undefined, 'template comments are ignored');
  });

  test('proposalIssue builds an issue the generator can read back', () => {
    const p = {
      title: '放流後に急に釣れなくなる理由',
      goal: '放流後の失速に悩む人に、ウエイトの落とし方を伝える',
      facts: [{ text: '放流から時間がたつと魚は警戒して速い動きを見切りやすい', source: { title: 'エリア[解説]', url: 'https://example.com/a' } }, { text: '出典なしの事実' }],
      whyNow: '梅雨の増水期に検索が増える',
      recommendedMode: 'slide' as const,
      modeReason: '図解カードとスペック表で見せられるため',
    };
    const withBgm: ShortVideoPlan = { ...plan, bgm: 'harvest.mp3', youtubeTitle: 'タイトル案' };
    const issue = proposalIssue(p, withBgm, normalizeCritique({ scores: { hook: 10 } as never }));
    assert.equal(issue.title, '[動画] 放流後に急に釣れなくなる理由');
    assert.deepEqual(issue.labels, ['video-proposal']);
    assert.match(issue.body, /推奨: \*\*`video-slide`\*\*/);
    assert.match(issue.body, /⚠️ 合格点に届いていません/);
    assert.match(issue.body, /\[エリア解説\]\(https:\/\/example\.com\/a\)/);
    const back = parseVideoIssue(issue.title, issue.body);
    assert.match(back.goal, /^放流後の失速に悩む人に/);
    assert.match(back.goal, /放流から時間がたつと魚は警戒して速い動きを見切りやすい/);
    assert.equal(back.script.hook, plan.hook);
    assert.equal(back.script.scenes?.length, plan.scenes.length);
    assert.equal(back.script.bgm, 'harvest.mp3');
    assert.equal(back.asIs, false);
    assert.ok(issue.body.startsWith('<!-- video-status:start -->'), 'the status comes first');
    assert.match(issue.body, /💡 提案/);
    assert.match(issue.body, /ラベル `video-slide`（推奨）を付けると作ります/);
    assert.ok(readCheckedPlan(issue.body), 'the checked plan is still readable with the status on top');
  });

  test('video status: shows scores and links at the top, keeps history, and is stripped for the AI', () => {
    const body = '## 動画の狙い\n増水時のミノー選び\n\n## 台本\n### フック\nx';
    const s1 = nextVideoStatus(undefined, { at: '2026-12-01T01:00:00Z', result: 'draft', mode: 'slide', scriptScore: 84, videoScore: 70, durationSec: 31.6, veoClips: 0, runUrl: 'https://github.com/o/r/actions/runs/1', storagePath: 'gs://b/shorts/a b.mp4' }, 'proj');
    const b1 = upsertVideoStatus(body, videoStatusBlock(s1));
    assert.match(b1, /📝 下書き/);
    assert.match(b1, /84 \/ 100（合格 80） ✅/);
    assert.match(b1, /70 \/ 100（合格 75） ❌/);
    assert.match(b1, /\[▶ 再生・ダウンロード\]\(https:\/\/storage\.cloud\.google\.com\/b\/shorts\/a%20b\.mp4\)/);
    assert.match(b1, /Artifacts\]\(https:\/\/github\.com\/o\/r\/actions\/runs\/1\)（2026\/12\/31 まで）/);
    assert.match(b1, /約 32 秒/);
    assert.match(b1, /\{\{RESULT_COMMENT_URL\}\}/, 'the workflow fills in the result comment link');
    assert.doesNotMatch(b1, /これまでの実行/, 'no history table for the first run');
    assert.equal(stripVideoStatus(b1), body);

    const s2 = nextVideoStatus(readVideoStatus(b1), { at: '2026-12-02T01:00:00Z', result: 'done', mode: 'veo', scriptScore: 88, videoScore: 81, veoClips: 1, storagePath: 'gs://b/shorts/c.mp4' }, 'proj');
    const b2 = upsertVideoStatus(b1, videoStatusBlock(s2));
    assert.equal(b2.match(/video-status:start/g)?.length, 1, 'replaced, not duplicated');
    assert.match(b2, /✅ 完成/);
    assert.match(b2, /これまでの実行（2 回）/);
    assert.match(b2, /\[a b\.mp4\]/);
    assert.equal(readVideoStatus(b2)?.runs.length, 2);
    assert.equal(stripVideoStatus(b2), body);
    assert.equal(parseVideoIssue('t', b2).goal, '増水時のミノー選び');
  });

  test('video status and result comment leave a Google Drive link slot only when Drive is configured', () => {
    const run = { at: '2026-12-22T01:00:00Z', result: 'done' as const, mode: 'slide' as const, videoScore: 80, storagePath: 'gs://b/shorts/x.mp4', file: 'x.mp4' };
    const withDrive = videoStatusBlock(nextVideoStatus(undefined, { ...run, driveFolder: 'keiryu-shorts' }));
    assert.match(withDrive, /\| 最新の動画 \| \{\{GDRIVE_LINK\}\} \/ \[▶ 再生・ダウンロード\]/, 'Drive comes first');
    assert.match(withDrive, /マイドライブ\/keiryu-shorts\/x\.mp4/);
    const without = videoStatusBlock(nextVideoStatus(undefined, run));
    assert.doesNotMatch(without, /GDRIVE_LINK|マイドライブ/);
    const common = { review: review({}), decision: decide(review({}), 'review', false), plan, mode: 'slide' as const, durationSec: 30, veoClips: 0, notes: [], runUrl: 'https://r' };
    assert.match(resultComment({ ...common, driveFolder: 'keiryu-shorts' }), /- ダウンロード: \{\{GDRIVE_LINK\}\} \/ \[Actions/);
    assert.doesNotMatch(resultComment(common), /GDRIVE_LINK/);
  });

  test('storageLinks only accepts gs:// paths', () => {
    assert.equal(storageLinks('https://example.com/x.mp4'), undefined);
    assert.equal(storageLinks('gs://b/x.mp4', 'p')?.console, 'https://console.cloud.google.com/storage/browser/_details/b/x.mp4?project=p');
  });

  test('existing videos: the final script is read from the result comment, else from the body', () => {
    const comment = resultComment({
      review: review({}),
      decision: decide(review({}), 'review', false),
      plan: { ...plan, hook: '完成版のフック', scenes: [{ source: { kind: 'page', path: '/lures/a/' }, line: '完成版の一文。' }] },
      mode: 'slide',
      durationSec: 24,
      veoClips: 0,
      notes: [],
      runUrl: 'u',
    });
    const script = extractScriptFromComment(comment);
    assert.match(script ?? '', /^## 台本/);
    const done = summarizeExistingVideo({ number: 69, title: '[動画] ハイバースト を紹介', status: 'done', body: ISSUE, script });
    assert.equal(done.title, 'ハイバースト を紹介');
    assert.equal(done.hook, '完成版のフック', 'the rendered script wins over the issue body');
    assert.deepEqual(done.pages, ['/lures/a/']);
    const proposal = summarizeExistingVideo({ number: 80, title: '[動画] 案', status: 'proposal', body: ISSUE });
    assert.equal(proposal.hook, '迷ったら50mmのS');
    assert.match(proposal.goal, /^エリア初心者に/);
    assert.match(describeExistingVideos([done, proposal]), /^- #80［proposal］案[\s\S]*- #69［done］ハイバースト を紹介/);
    assert.equal(extractScriptFromComment('no script here'), undefined);
  });

  test('textSimilarity / findDuplicate catch the same theme in other words', () => {
    assert.equal(textSimilarity('abc', 'abc'), 1);
    assert.equal(textSimilarity('', 'abc'), 0);
    const existing = [
      { number: 1, title: '増水', text: '梅雨の増水でミノーが浮き上がる原因とヘビーシンキングの選び方' },
      { number: 2, title: '渇水', text: '夏の渇水で警戒したヤマメに効くフローティングミノー' },
    ];
    assert.equal(findDuplicate('梅雨の増水でミノーが浮き上がるときの原因と選び方', existing)?.number, 1);
    assert.equal(findDuplicate('バルサミノーとインジェクションの違いを比較', existing), undefined);
  });

  test('wrapTelop wraps by width, avoids line-start punctuation and splits Latin cleanly', () => {
    assert.equal(displayWidth('abあ'), 2);
    const lines = wrapTelop('定番の50mmシンキングミノー、迷ったらまずこれを選べば間違いなし', 10);
    for (const l of lines) assert.ok(displayWidth(l) <= 10, l);
    for (const l of lines) assert.ok(!/^[、。]/.test(l), l);
    assert.ok(lines.length <= 3);
    assert.ok(lines[lines.length - 1].endsWith('…'));
  });

  test('splitCaptions balances 2-line captions without orphan tails or dropping text', () => {
    const line = 'シンキングは中層を安定して泳ぎます。迷ったら、まずは定番の50mmから試してみるのがおすすめです。';
    const chunks = splitCaptions(line, 12);
    assert.ok(chunks.length >= 2);
    for (const c of chunks) {
      assert.ok(c.length <= 2);
      for (const l of c) assert.ok(displayWidth(l) <= 12, l);
    }
    assert.equal(chunks.flat().join(''), line.replace(/\s/g, ''));

    assert.deepEqual(splitCaptions('同じ50mmでも浮力で攻められる流れが変わります。', 15), [
      ['同じ50mmでも浮力で', '攻められる流れが変わります。'],
    ]);
    const longNoComma = splitCaptions('逆に重すぎるヘビーシンキングは浅い小渓流だと根掛かりしやすいです。', 15);
    assert.equal(longNoComma.map((c) => c.join('')).join(''), '逆に重すぎるヘビーシンキングは浅い小渓流だと根掛かりしやすいです。');
    assert.ok(longNoComma.every((c) => c.join('').length >= 6), `expected balanced chunks without orphan tail, got ${JSON.stringify(longNoComma)}`);
  });

  test('comments: the script can be pasted back into the issue and parsed', () => {
    const back = parseVideoIssue('t', planToIssueScript(plan));
    assert.equal(back.script.hook, plan.hook);
    assert.deepEqual(back.script.scenes, plan.scenes.map((s) => ({ source: s.source, overlay: undefined, line: s.line, telop: s.telop, focus: undefined, scrollY: undefined })));
    const rich: ShortVideoPlan = {
      ...plan,
      scenes: [
        { source: { kind: 'media', url: 'gs://b/assets/broll/stream.mp4' }, overlay: '/images/lures/x.jpg', line: '一', telop: 't' },
        { source: { kind: 'page', path: '/lures/x/' }, focus: '基本スペック', scrollY: 120, line: '二' },
        { source: { kind: 'page', path: '/lures/x/' }, scrollY: 700, line: '三' },
      ],
    };
    const richBack = parseVideoIssue('t', planToIssueScript(rich)).script.scenes!;
    assert.equal(richBack[0].overlay, '/images/lures/x.jpg');
    assert.deepEqual(richBack[0].source, { kind: 'media', url: 'gs://b/assets/broll/stream.mp4' });
    assert.deepEqual([richBack[1].focus, richBack[1].scrollY], ['基本スペック', 120]);
    assert.deepEqual([richBack[2].focus, richBack[2].scrollY], [undefined, 700]);
    assert.match(discussionComment(review({ verdict: 'discuss', score: 1, problems: ['p'], proposals: ['q'] })), /\/video as-is/);
    assert.equal(normalizePath('/lures/x'), '/lures/x/');
  });

  test('sitePageIssues requires at least one site page beat, and QA/history visibility issues escalate to cards (PR 97)', () => {
    const cardOnly: ShortVideoPlan = {
      ...plan,
      scenes: [
        {
          source: {
            kind: 'card',
            card: { template: 'vs-depth', leftLabel: 'S', rightLabel: 'HS', leftBuoyancy: 'sinking', rightBuoyancy: 'heavy-sinking' },
          },
          line: '浮力を比較',
        },
      ],
    };
    const withPage: ShortVideoPlan = {
      ...plan,
      scenes: [...cardOnly.scenes, { source: { kind: 'page', path: '/' }, line: 'エリアトラウトルアー図鑑で検索', focus: '件のエリアルアーが見つかりました' }],
    };
    assert.equal(hasSitePage(cardOnly), false);
    assert.equal(sitePageIssues(cardOnly).length, 1);
    assert.equal(hasSitePage(withPage), true);
    assert.equal(sitePageIssues(withPage).length, 0);

    // 不合格かつ readability が低い page 含有動画は high 問題なしでも card 切替で再生成
    const lowReadQa = normalizeQa({
      scores: { opening: 16, readability: 11, sync: 12, visual: 14, audio: 12, overall: 6 },
      issues: [{ severity: 'medium', detail: 'サイト画面の文字が小さく見づらい', fix: '見やすくする' }],
      summary: '少し見づらい',
    });
    assert.equal(shouldRebuildForQa(lowReadQa, withPage).rebuild, true);
    assert.equal(shouldRebuildForQa(lowReadQa, withPage).escalateToCard, true);
    assert.match(cardEscalationFeedback(lowReadQa, withPage) ?? '', /card への切替指示/);
    // page が1つもなければ card への切替再生成は発動しない
    assert.equal(shouldRebuildForQa(lowReadQa, cardOnly).rebuild, false);

    // 合格動画は再生成しない
    const passingQa = normalizeQa({
      scores: { opening: 18, readability: 18, sync: 14, visual: 18, audio: 14, overall: 8 },
      issues: [],
      summary: '良好',
    });
    assert.equal(shouldRebuildForQa(passingQa, withPage).rebuild, false);

    // 視認性以外の理由で少し低いだけ（high なし）なら再生成しない
    const nonVisFailQa = normalizeQa({
      scores: { opening: 12, readability: 17, sync: 10, visual: 16, audio: 10, overall: 5 },
      issues: [{ severity: 'medium', detail: 'テンポが少し遅い', fix: '短くする' }],
      summary: 'テンポ改善の余地あり',
    });
    assert.equal(shouldRebuildForQa(nonVisFailQa, withPage).rebuild, false);

    // Issue 履歴で視認性指摘や不合格が2回続いたらエスカレーション
    const botReply = (score: number, read: number, note = '') => ({
      author: 'github-actions[bot]',
      createdAt: '2026-12-16T00:00:00Z',
      body: `## 🎬 動画ができました\n### 品質チェック\n- 完成した動画: **${score} / 100**（合格 75）\n| 文字の読みやすさ | ${read} / 20 |\n${note}\n### 台本\n...`,
    });
    assert.equal(detectRepeatedVisibilityIssues([botReply(80, 18)]).escalate, false);
    assert.equal(detectRepeatedVisibilityIssues([botReply(70, 12)]).escalate, false);
    const repeatedByHuman = detectRepeatedVisibilityIssues([
      botReply(70, 12),
      { author: 'hagetak', createdAt: '2026-12-16T01:00:00Z', body: 'やっぱりサイト画面の文字が被って見づらい' },
    ]);
    assert.equal(repeatedByHuman.escalate, true);
    assert.equal(repeatedByHuman.visibilityHits, 2);
    assert.match(repeatedByHuman.guidance ?? '', /最低 1 ビートはサイト画面/);

    const repeatedByLowScore = detectRepeatedVisibilityIssues([botReply(68, 16), botReply(71, 16)]);
    assert.equal(repeatedByLowScore.escalate, true);
    assert.equal(repeatedByLowScore.failedVideoCount, 2);
  });

  test('video-assets.json と /art/ 素材の許可・パース・整形', () => {
    // /art/ パスの許可とトラバーサル拒否
    assert.equal(isAllowedMediaUrl('/art/common/area-vertical-9x16.webp'), true);
    assert.equal(isAllowedMediaUrl('/art/site/hero-area.webp'), true);
    assert.equal(isAllowedMediaUrl('/art/icon/brand-mark.webp'), true);
    assert.equal(isAllowedMediaUrl('/art/site/../../secret.png'), false);
    assert.equal(isAllowedMediaUrl('/art/unknown/foo.png'), false);

    // 台本セルのパース（単体 & 背景 + ルアー画像 overlay）
    assert.deepEqual(parseSourceCell('/art/site/banner-lures.webp'), {
      kind: 'media',
      url: '/art/site/banner-lures.webp',
    });
    assert.deepEqual(
      parseVisualCell('/art/common/area-vertical-9x16.webp + /images/lures/forest-miu.jpg'),
      {
        source: { kind: 'media', url: '/art/common/area-vertical-9x16.webp' },
        overlay: '/images/lures/forest-miu.jpg',
      }
    );

    // data/video-assets.json の全エントリが実ファイルを持ち、許可リストを通る
    const raw = JSON.parse(fs.readFileSync('data/video-assets.json', 'utf8')) as {
      assets: { path: string; title: string; description: string; renderMode?: 'fullbleed' | 'float'; aspect?: string; supportsOverlay?: boolean; bestFor?: string[]; avoidFor?: string[] }[];
    };
    assert.ok(Array.isArray(raw.assets) && raw.assets.length >= 3);
    const seen = new Set<string>();
    for (const a of raw.assets) {
      assert.ok(!seen.has(a.path), `重複パス: ${a.path}`);
      seen.add(a.path);
      assert.equal(isAllowedMediaUrl(a.path), true, `未許可のパス: ${a.path}`);
      assert.equal(fs.existsSync(`public${a.path}`), true, `実ファイルが存在しない: public${a.path}`);
      assert.ok(a.title.trim().length > 0 && a.description.trim().length > 0);
    }

    const formatted = describeVideoAssets(raw.assets);
    assert.match(formatted, /\/art\/common\/area-vertical-9x16\.webp/);
    assert.match(formatted, /全面背景/);
    assert.match(formatted, /中央カード表示/);
    assert.equal(describeVideoAssets([]), '（なし）');
  });

  test('小数の重さは「てん」と読ませる', () => {
    assert.equal(toSpeech('1.6gのスプーン'), '1点6グラムのスプーン');
    assert.equal(toSpeech('0.8g〜1.2g'), '0点8グラムから1点2グラム');
    assert.equal(toSpeech('2.2g / 3.5g'), '2点2グラム / 3点5グラム');
    assert.equal(toSpeech('25mmと30mm'), '25ミリと30ミリ', '整数はそのまま');
  });

  test('エリアの難読語は、すべて読み辞書で読みに直る', () => {
    const terms = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/video-glossary.json'), 'utf8')).terms as GlossaryTerm[];
    const text = DIFFICULT_READING_WORDS.join('、');
    assert.deepEqual(unreadDifficultWords(text), [...DIFFICULT_READING_WORDS], '辞書なしでは全部指摘される');
    assert.deepEqual(unreadDifficultWords(text, terms), [], '辞書があれば指摘されない');
    assert.equal(toSpeech('管釣りで放流魚を狙う', buildReadings(terms)).includes('管釣り'), false);
  });

  test('生成前ゲート: 読み辞書にない難読語・ロゴ素材・数の混同・カードと話の不一致を指摘する', () => {
    const page = { kind: 'page' as const, path: '/' };
    const plan = (scenes: ShortVideoPlan['scenes']) => ({ scenes });
    assert.deepEqual(checkPreGenerationGates(plan([{ source: page, line: '1点6グラムで中層を通す' }])), []);
    assert.match(checkDifficultWordReadings(plan([{ source: page, line: '魚影が濃い日は' }])).join(), /魚影/);
    assert.deepEqual(
      checkDifficultWordReadings(plan([{ source: page, line: '魚影が濃い日は' }]), [['魚影', 'ぎょえい']]),
      [],
      '読みを指定すれば指摘しない'
    );
    assert.equal(isForbiddenSoloAsset('/images/brands/forest.png'), true);
    assert.equal(isForbiddenSoloAsset('/images/lures/forest-miu-logo.png'), true);
    assert.equal(isForbiddenSoloAsset('/images/lures/forest-miu.webp'), false);
    assert.match(
      checkAssetUsage(plan([{ source: { kind: 'media', url: '/images/brands/forest.png' }, line: 'x' }])).join(),
      /ロゴかパッケージ/
    );
    assert.match(checkDataStatNumberFields(plan([{ source: page, line: 'モデル数とカラー展開を合算すると120本' }])).join(), /混ぜている/);
    const dataStat = (footnote?: string) =>
      plan([{ source: { kind: 'card', card: { template: 'data-stat', title: 't', value: '12', unit: '本', ...(footnote ? { footnote } : {}) } as never }, line: 'スプーンは12本' }]);
    assert.match(checkDataStatNumberFields(dataStat()).join(), /出典がない/);
    assert.deepEqual(checkDataStatNumberFields(dataStat('図鑑の掲載モデル数を集計')), []);
    const vsDepth = (line: string) =>
      plan([{ source: { kind: 'card', card: { template: 'vs-depth', leftLabel: 'A', rightLabel: 'B' } as never }, line }]);
    assert.match(checkVisualNarrationMatch(vsDepth('今日は晴れ')).join(), /vs-depth/);
    assert.deepEqual(checkVisualNarrationMatch(vsDepth('沈む速さが違う')), []);
  });
});
