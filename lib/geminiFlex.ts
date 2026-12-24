/**
 * Vertex AI の Flex PayGo（標準の半額。応答は標準より遅く、混雑時は断られることがある）で Gemini を呼ぶ。
 * https://docs.cloud.google.com/vertex-ai/generative-ai/docs/flex-paygo
 *
 * - 環境変数 GEMINI_SERVICE_TIER=flex のときだけ使う（ワークフローごとに指定。人がすぐ結果を待つ処理は標準のまま）。
 * - Flex は global エンドポイントだけ。location が global 以外なら標準で呼ぶ。
 * - Flex が混雑で断られたら（429 / RESOURCE_EXHAUSTED）、その呼び出しだけ標準料金で1回やり直す（処理を止めない）。
 */
import { GoogleGenAI } from '@google/genai';

export const FLEX_HEADERS: Readonly<Record<string, string>> = {
  'X-Vertex-AI-LLM-Request-Type': 'shared',
  'X-Vertex-AI-LLM-Shared-Request-Type': 'flex',
};

/** Flex の使用状況（費用の概算・ログ用） */
export const flexStats = { calls: 0, fallbacks: 0 };

export function isFlexRequested(env: Record<string, string | undefined> = process.env): boolean {
  return (env.GEMINI_SERVICE_TIER || '').trim().toLowerCase() === 'flex';
}

/** Flex を使える条件か（頼まれていて、global エンドポイント） */
export function shouldUseFlex(location: string, env: Record<string, string | undefined> = process.env): boolean {
  return isFlexRequested(env) && location.trim().toLowerCase() === 'global';
}

/** 混雑で断られたエラーか */
export function isThrottled(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = e?.status ?? e?.code;
  if (status === 429) return true;
  return /RESOURCE_EXHAUSTED/.test(String(e?.message ?? ''));
}

/**
 * トークン費用に掛ける係数（Flex は標準の 0.5 倍）。標準でやり直した分は標準料金として、呼び出し回数で按分する。
 * 検索グラウンディングの料金は Flex でも変わらないので掛けない。
 */
export function tokenCostFactor(stats: { calls: number; fallbacks: number } = flexStats): number {
  if (stats.calls <= 0) return 1;
  const flexShare = Math.max(0, stats.calls - stats.fallbacks) / stats.calls;
  return 1 - flexShare * 0.5;
}

/** ログ用の一行（Flex を使っていないときは空） */
export function flexSummary(stats: { calls: number; fallbacks: number } = flexStats): string {
  if (stats.calls <= 0) return '';
  return `Flex PayGo: ${stats.calls} 回（うち混雑で標準料金に切り替え ${stats.fallbacks} 回）`;
}

type VertexOptions = { project: string; location: string };

/**
 * Vertex AI の Gemini クライアントを作る。Flex を使える条件なら Flex で呼び、断られたら標準で1回やり直す。
 * それ以外は今までどおりの標準のクライアントを返す。
 */
export function createVertexGemini(opts: VertexOptions, env: Record<string, string | undefined> = process.env): GoogleGenAI {
  const standard = new GoogleGenAI({ vertexai: true, project: opts.project, location: opts.location });
  if (!shouldUseFlex(opts.location, env)) {
    if (isFlexRequested(env)) console.warn(`[Gemini] Flex PayGo は global エンドポイントだけのため、標準で呼びます（location=${opts.location}）`);
    return standard;
  }
  const flex = new GoogleGenAI({
    vertexai: true,
    project: opts.project,
    location: opts.location,
    httpOptions: { headers: { ...FLEX_HEADERS } },
  });
  wrapWithFallback(flex, standard);
  console.log('[Gemini] Flex PayGo で呼びます（混雑で断られたら標準料金で1回やり直し）');
  return flex;
}

/** flex の generateContent を、断られたら standard で1回やり直すように差し替える（テストのため分けてある） */
export function wrapWithFallback(
  flex: Pick<GoogleGenAI, 'models'>,
  standard: Pick<GoogleGenAI, 'models'>,
  stats: { calls: number; fallbacks: number } = flexStats,
  log: (msg: string) => void = (m) => console.warn(m)
): void {
  const flexGenerate = flex.models.generateContent.bind(flex.models);
  const standardGenerate = standard.models.generateContent.bind(standard.models);
  flex.models.generateContent = async (params) => {
    stats.calls += 1;
    try {
      return await flexGenerate(params);
    } catch (e) {
      if (!isThrottled(e)) throw e;
      stats.fallbacks += 1;
      log('[Gemini] Flex PayGo が混雑で断られたため、この呼び出しは標準料金でやり直します');
      return standardGenerate(params);
    }
  };
}
