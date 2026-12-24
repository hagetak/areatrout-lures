/**
 * AI がショート動画のテーマを考え、台本つきの Issue の下書きを作る（.github/workflows/video-propose.yml）。
 *
 * 1. 調べる: Google 検索（Vertex AI の Gemini + 検索グラウンディング）で、よく検索される悩み・流行・あるあるを出典つきで集める
 *    （テーマを指定した場合は、そのテーマを優先して調べる）
 * 2. 選ぶ: 件数ぶんのテーマを決める。slide / veo のどちらが向くかと、その理由も付ける
 * 3. 台本: 動画生成と同じ構成作家・批評家で、テーマごとに台本を書き、採点し、書き直す
 *
 * 出力: .tmp-video/proposals.json（ワークフローが Issue にする。video-proposal ラベルだけを付けるので、勝手に動画は作られない）
 *
 *   PROPOSAL_COUNT=3 PROPOSAL_THEMES="放流直後のスプーン選び、デッドスロー用クランク" GCP_PROJECT_ID=... pnpm exec tsx scripts/short-video/propose.ts
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { Schema, ThinkingLevel, Type } from '@google/genai';
import {
  checkPlanLength,
  checkPreGenerationGates,
  critiquePassed,
  critiqueToFeedback,
  describeExistingVideos,
  findDuplicate,
  proposalIssue,
  ScriptCritique,
  sitePageIssues,
  VideoProposal,
} from '../../lib/shortVideo';
import { callTimeoutMs, remainingMs, setRunBudget, withRetry } from '../../lib/retry';
import { env, GEMINI_MODEL, PROJECT_ID, SITE, siteCatalog, siteCatalogStats, WORK_DIR } from './config';
import { critiqueScript, existingVideos, glossary, IssueInput, writeScript } from './ai';
import { gemini, listLibrary } from './gcp';
import { isGroundingRedirectUrl, resolveGroundingRedirectUrl } from '../resolve_grounding_urls';

/** 1回に提案する件数（最大 3。Vertex AI の上限と、GitHub Actions の実行時間を抑えるため） */
const COUNT = Math.min(3, Math.max(1, Number.parseInt(env('PROPOSAL_COUNT', '3'), 10) || 3));
/** この実行の時間の予算（分）。超えそうなら新しいテーマに着手せず、できた分だけ Issue にする */
const BUDGET_MIN = Number.parseInt(env('RUN_BUDGET_MIN', '10'), 10) || 10;
const THEMES = env('PROPOSAL_THEMES')
  .split(/[\n、,，]/)
  .map((t) => t.trim())
  .filter(Boolean)
  .slice(0, 10);
/** 台本の書き直しの上限（最初の1回を含む）。書き直すのは、事実の誤り・必ず直す点があるときだけ */
const MAX_ROUNDS = 2;

type Source = { title: string; url: string };
/** 選び直しの上限（既存の動画と似すぎたテーマを捨てて、足りない分を選び直す） */
const MAX_PICK_ROUNDS = 3;

// ---------------------------------------------------------------------------
// 1. 調べる

async function research(existing: string): Promise<{ text: string; sources: Source[] }> {
  const extra = Math.max(0, COUNT - THEMES.length);
  const today = new Date().toISOString().slice(0, 10);
  const prompt = `
あなたは、日本の${SITE.prompt.genre}系ショート動画のリサーチャーです。今日は ${today} です。
${SITE.description}「${SITE.name}」で紹介するショート動画のテーマを探すため、Google 検索で調べてください。
視聴者: ${SITE.audience}

${THEMES.length ? `# 必ず調べるテーマ\n${THEMES.map((t) => `- ${t}`).join('\n')}\n` : ''}${
    extra > 0
      ? `# テーマの候補を探す（${extra * 2} 個ほど）
日本で${SITE.prompt.researchKeywords}に関して、今よく検索されている悩み・疑問・話題を探す。例:
${SITE.prompt.researchExamples.map((e) => `- ${e}`).join('\n')}
`
      : ''
  }
# 各テーマについて書くこと
- 何が検索・話題になっているか（どんな人が、何に困っているか）
- 一般的に正しいとされる事実（数字があれば数字）と、その出典
- 動画にするときの切り口（「〇〇な川なら△△」のように、見た人が1つ得をする形）

# 既存の動画（同じテーマ・切り口は探さない。同じテーマなら別の切り口を探す）
${existing}

# 注意
- 出典のはっきりしない噂・個人の感想を事実として書かない
- 特定のメーカーを貶める内容・安全や法令に反する内容は扱わない
`;
  const res = await withRetry('Gemini（調査）', () =>
    gemini().models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(callTimeoutMs(180_000)),
        tools: [{ googleSearch: {} }],
        temperature: 0.4,
        maxOutputTokens: 6000,
      },
    })
  );
  const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const raw = chunks.flatMap((c) => (c.web?.uri ? [{ title: c.web.title ?? c.web.uri, url: c.web.uri }] : [])).slice(0, 20);
  const resolved = await Promise.all(
    raw.map(async (s) => {
      const url = await resolveGroundingRedirectUrl(s.url).catch(() => undefined);
      return url && !isGroundingRedirectUrl(url) ? { title: s.title, url } : undefined;
    })
  );
  const sources = [...new Map(resolved.filter((s): s is Source => Boolean(s)).map((s) => [s.url, s])).values()];
  return { text: (res.text ?? '').slice(0, 12000), sources };
}

// ---------------------------------------------------------------------------
// 2. 選ぶ

const themesSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    themes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Issue のタイトル（全角30文字以内。動画の中身が分かる言葉で）' },
          goal: { type: Type.STRING, description: '動画の狙い（誰に・何を伝えて・見終わったらどうしてほしいか。1〜2文）' },
          facts: {
            type: Type.ARRAY,
            description: '台本の根拠になる一般的な事実（3〜5個）。sourceIndex は【出典一覧】の番号（なければ -1）',
            items: {
              type: Type.OBJECT,
              properties: { text: { type: Type.STRING }, sourceIndex: { type: Type.INTEGER } },
              required: ['text', 'sourceIndex'],
            },
          },
          whyNow: { type: Type.STRING, description: 'なぜ今このテーマか（検索されやすさ・季節・流行。1文）' },
          recommendedMode: { type: Type.STRING, enum: ['slide', 'veo'] },
          modeReason: { type: Type.STRING, description: 'slide / veo を勧める理由（1文）' },
        },
        required: ['title', 'goal', 'facts', 'whyNow', 'recommendedMode', 'modeReason'],
      },
    },
  },
  required: ['themes'],
};

async function pickThemes(found: { text: string; sources: Source[] }, existing: string, count: number, avoid: string[]): Promise<VideoProposal[]> {
  const prompt = `
あなたは、ショート動画の企画担当です。下の調査結果と【集計データ】から、「${SITE.name}」（${SITE.description}）のショート動画のテーマをちょうど ${count} 個選び、企画にしてください。
視聴者: ${SITE.audience}

# 選び方
${THEMES.length ? `- 次のテーマは必ず含める（この順で先頭に）: ${THEMES.join(' / ')}\n` : ''}- 検索・関心の需要がある / 見た人が20秒で「自分の川ならどっち？」と判定できる / 事実の裏付けがある（出典または集計データつき）/ 最後にサイトで絞り込みたくなる
- 構成の型（二択判定・症状→処方・データ分布・泳層・ウエイト判定・買う前の注意）がなるべくばらけるように選ぶ（同じ型ばかりにしない）
- 同じようなテーマを重ねない。【既存の動画】【今回すでに選んだ・見送ったテーマ】とテーマ・切り口が同じものは選ばない（同じテーマなら、誰向けか・何と比べるか・どの川の悩みかを変える）
- 出典のない噂、特定メーカーを貶める内容は選ばない

# slide / veo の選び方（費用と品質）
- slide（安い）: サイトのページ・ルアー画像・データ図解（水中VS断面図・ポンドの泳層適合図・集計グラフ・早見表）で見せる。**比較・選び方・データ分布・レンジ判定・スペックの話はこちら**。迷ったら slide
- veo（Veo の生成映像を1本混ぜる。数百円）: ${SITE.prompt.generalFacts}のような「場面・雰囲気」を最初の1秒で見せないと伝わりにくいテーマだけ。
  映像は製品名・文字なしの汎用的なもの（例: ${SITE.prompt.veoSceneExample}）になることを前提に判断する

# 集計データ（ビルド時点の実測値。データ分布やレンジ判定テーマのネタ元にしてよい）
${siteCatalogStats()}

# 既存の動画（［done］作成済み・［proposal］提案中・［closed］見送り）
${existing}

# 今回すでに選んだ・見送ったテーマ
${avoid.length ? avoid.map((t) => `- ${t}`).join('\n') : '（なし）'}

# 出典一覧（sourceIndex で指す）
${found.sources.map((s, i) => `${i}. ${s.title} ${s.url}`).join('\n') || '（なし）'}

# 調査結果
${found.text}
`;
  const res = await withRetry('Gemini（テーマ選び）', () =>
    gemini().models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(callTimeoutMs(120_000)),
        responseMimeType: 'application/json',
        responseSchema: themesSchema,
        temperature: 0.6,
      },
    })
  );
  type Raw = { themes: (Omit<VideoProposal, 'facts'> & { facts: { text: string; sourceIndex: number }[] })[] };
  const raw = JSON.parse(res.text ?? '{}') as Raw;
  return (raw.themes ?? []).slice(0, count).map((t) => ({
    ...t,
    recommendedMode: t.recommendedMode === 'veo' ? 'veo' : 'slide',
    facts: (t.facts ?? []).map((f) => ({ text: f.text, source: found.sources[f.sourceIndex] })),
  }));
}

// ---------------------------------------------------------------------------
// 3. 台本

/** 台本を書くときの「Issue」。動画の狙いと根拠だけを書いた下書き */
function draftIssue(p: VideoProposal): IssueInput {
  const facts = p.facts.map((f) => `- ${f.text}${f.source ? `（出典: ${f.source.title} ${f.source.url}）` : ''}`);
  return {
    title: `[動画] ${p.title}`,
    body: ['## 動画の狙い', p.goal, ...(facts.length ? ['', '### 根拠（ネットの調査・出典つき）', ...facts] : [])].join('\n'),
    comments: [],
  };
}

async function main() {
  if (!PROJECT_ID) throw new Error('GCP_PROJECT_ID が未設定です');
  setRunBudget(BUDGET_MIN);
  await fs.mkdir(WORK_DIR, { recursive: true });
  const out = path.join(WORK_DIR, 'proposals.json');
  const summaries = await existingVideos();
  const existing = describeExistingVideos(summaries);
  const catalog = siteCatalog();
  const library = await listLibrary();

  console.log(`[1/3] 調べています（${COUNT} 件${THEMES.length ? `、指定テーマ: ${THEMES.join(' / ')}` : ''}、既存の動画 ${summaries.length} 件）`);
  const found = await research(existing);
  console.log(`  出典 ${found.sources.length} 件`);

  console.log('[2/3] テーマを選んでいます');
  const compared = summaries.map((v) => ({ number: v.number, title: v.title, text: `${v.title} ${v.goal}` }));
  const themes: VideoProposal[] = [];
  const avoid: string[] = [];
  for (let round = 1; themes.length < COUNT && round <= MAX_PICK_ROUNDS; round++) {
    for (const t of await pickThemes(found, existing, COUNT - themes.length, avoid)) {
      const text = `${t.title} ${t.goal}`;
      const dup = findDuplicate(text, [...compared, ...themes.map((x, i) => ({ number: -(i + 1), title: x.title, text: `${x.title} ${x.goal}` }))]);
      if (dup) {
        console.log(`  見送り: 「${t.title}」は ${dup.number > 0 ? `#${dup.number}` : '今回の別の案'}「${dup.title}」と似ている（${dup.score.toFixed(2)}）`);
        avoid.push(t.title);
        continue;
      }
      if (themes.length < COUNT) themes.push(t);
    }
  }
  themes.forEach((t, i) => console.log(`  ${i + 1}. ${t.title}（${t.recommendedMode}）`));

  console.log('[3/3] 台本を書いています');
  const issues = [];
  const failed: string[] = [];
  for (const [n, t] of themes.entries()) {
    if (remainingMs() < 3 * 60_000) {
      console.warn(`  時間の予算が残り少ないため、残り ${themes.length - n} 件は見送りました`);
      failed.push(...themes.slice(n).map((x) => `${x.title}（時間切れ）`));
      break;
    }
    try {
      const target = draftIssue(t);
      const maxVeo = t.recommendedMode === 'veo' ? 1 : 0;
      let review = await writeScript({ catalogText: catalog.text, library, target, maxVeo, command: 'review', existing });
      let crit: ScriptCritique | undefined;
      for (let round = 1; ; round++) {
        crit = await critiqueScript(review.plan, catalog.text, target, existing);
        const gateIssues = checkPreGenerationGates(review.plan, { readings: [...glossary(), ...(review.plan.readings ?? [])] });
        const structuralIssues = [...checkPlanLength(review.plan), ...sitePageIssues(review.plan), ...gateIssues];
        console.log(`  「${t.title}」${round} 回目: ${crit.total}/100`);
        const mustRewrite = crit.factIssues.length > 0 || crit.mustFix.length > 0 || structuralIssues.length > 0;
        if (critiquePassed(crit, structuralIssues) || !mustRewrite || round >= MAX_ROUNDS || remainingMs() < 2 * 60_000) break;
        review = await writeScript({
          catalogText: catalog.text,
          library,
          target,
          maxVeo,
          command: 'review',
          existing,
          feedback: { plan: review.plan, notes: critiqueToFeedback(crit, structuralIssues) },
        });
      }
      issues.push(proposalIssue(t, review.plan, crit, review.angles));
      await fs.writeFile(out, JSON.stringify(issues, null, 2));
    } catch (e) {
      console.error(`  「${t.title}」は作れませんでした: ${(e as Error).message.slice(0, 300)}`);
      failed.push(t.title);
    }
  }
  if (issues.length === 0) throw new Error(`台本を1件も作れませんでした（${failed.join(' / ')}）`);
  if (failed.length) console.warn(`作れなかったテーマ: ${failed.join(' / ')}（もう一度実行するか、テーマに指定してください）`);

  console.log(`完了: ${issues.length} 件 → ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
