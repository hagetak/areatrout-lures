/**
 * 記事の自動生成・修正で使う Gemini 呼び出し（JSON で受ける）と、使った量・概算費用の記録。
 * GitHub Actions では Vertex AI（GCP_PROJECT_ID・Workload Identity）、手元では GEMINI_API_KEY でも動く。
 */
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Schema, ThinkingLevel } from '@google/genai';
import { withRetry } from '../../lib/retry';
import { createVertexGemini, flexSummary, tokenCostFactor } from '../../lib/geminiFlex';
import { WritingGuide } from '../../lib/articleWriter';

export const ARTICLE_MODEL = (process.env.ARTICLE_GEMINI_MODEL || '').trim() || 'gemini-3.8-flash';
export const DRY_RUN = /^(1|true|yes)$/i.test(process.env.DRY_RUN || '');

const usage = { calls: 0, input: 0, output: 0, searches: 0 };

/** ウェブ検索で参照したページ（Vertex AI のリダイレクト URL のまま。表示前に resolveSources で解決する） */
export const groundingSources = new Map<string, string>(); // uri -> title

/** ウェブ検索（Google 検索グラウンディング）を使うか。ARTICLE_WEB_SEARCH=false で切る */
export const WEB_SEARCH = !/^(0|false|no)$/i.test(process.env.ARTICLE_WEB_SEARCH || 'true');

function ratesPer1M(model: string): { input: number; output: number } {
  // scripts/batch_enrich_lures.ts と同じ目安（USD / 100万トークン）
  if (model.includes('3.5-flash-lite') || model.includes('2.5-flash')) return { input: 0.3, output: 2.5 };
  if (model.includes('3.8-flash')) return { input: 0.75, output: 3.75 };
  return { input: 1.25, output: 10.0 };
}

export function usageSummary(model = ARTICLE_MODEL): { text: string; usd: number } {
  const r = ratesPer1M(model);
  // 検索グラウンディングは 1,000 回あたり約 $35 の目安（Vertex AI の料金表）
  const usd = ((usage.input / 1e6) * r.input + (usage.output / 1e6) * r.output) * tokenCostFactor() + (usage.searches / 1000) * 35;
  return {
    usd,
    text: `${model}: ${usage.calls} 回、入力 ${usage.input.toLocaleString()} / 出力 ${usage.output.toLocaleString()} トークン、検索 ${usage.searches} 回、概算 $${usd.toFixed(3)}${flexSummary() ? `（${flexSummary()}）` : ''}`,
  };
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (client) return client;
  const project = (process.env.GCP_PROJECT_ID || '').trim();
  if (project) {
    const location = (process.env.GEMINI_LOCATION || process.env.GCP_LOCATION || '').trim() || 'global';
    client = createVertexGemini({ project, location });
  } else if (process.env.GEMINI_API_KEY) {
    client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  } else {
    throw new Error('環境変数 GCP_PROJECT_ID（Vertex AI）か GEMINI_API_KEY のどちらかを設定してください。');
  }
  return client;
}

export async function generateJson<T>(
  label: string,
  prompt: string,
  schema: Schema,
  opts: { maxOutputTokens?: number; temperature?: number; webSearch?: boolean } = {}
): Promise<T> {
  const ai = getClient();
  const res = await withRetry(label, () =>
    ai.models.generateContent({
      model: ARTICLE_MODEL,
      contents: prompt,
      config: {
        ...(opts.webSearch ? { tools: [{ googleSearch: {} }] } : {}),
        responseMimeType: 'application/json',
        responseSchema: schema,
        maxOutputTokens: opts.maxOutputTokens ?? 16384,
        temperature: opts.temperature ?? 0.8,
        ...(/^gemini-[3-9]/i.test(ARTICLE_MODEL)
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW, includeThoughts: false } }
          : {}),
      },
    })
  );
  usage.calls += 1;
  const grounding = res.candidates?.[0]?.groundingMetadata;
  usage.searches += grounding?.webSearchQueries?.length ?? 0;
  for (const chunk of grounding?.groundingChunks ?? []) {
    const uri = chunk.web?.uri;
    if (uri && !groundingSources.has(uri)) groundingSources.set(uri, chunk.web?.title ?? '');
  }
  usage.input += res.usageMetadata?.promptTokenCount ?? 0;
  usage.output += (res.usageMetadata?.candidatesTokenCount ?? 0) + (res.usageMetadata?.thoughtsTokenCount ?? 0);
  const text = res.text ?? '';
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${label}: AI の応答が JSON として読めませんでした（先頭: ${text.slice(0, 200)}）`);
  }
}

/** このリポジトリのサイト設定（doc/writing/sites/<site>.md） */
export const DEFAULT_SITE = 'areatrout-lures';

/** doc/writing/ の persona・文体ガイド・サイト設定を読む */
export function loadWritingGuide(site = process.env.ARTICLE_SITE || DEFAULT_SITE): WritingGuide {
  const dir = path.resolve('doc/writing');
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
  // このリポジトリは公開なので、書き手のペルソナと文体ガイドはファイルに置かず、Secret（環境変数）から読む
  const fromEnv = (file: string, env: string) => {
    if (fs.existsSync(path.join(dir, file))) return read(file);
    const v = (process.env[env] ?? '').trim();
    if (!v) console.warn(`::warning::${env} が未設定です（Secret に入れてください。doc/article-automation.md）`);
    return v || '（書き手のペルソナ・文体は未設定。です・ます調で、正直に、作り話をせずに書く）';
  };
  return {
    persona: fromEnv('persona.md', 'WRITING_PERSONA'),
    style: fromEnv('style-guide.md', 'WRITING_STYLE'),
    site: read(path.join('sites', `${site}.md`)),
  };
}

/** GitHub Actions の出力（$GITHUB_OUTPUT）に書く。手元では何もしない */
export function setOutput(name: string, value: string): void {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  const delim = `EOF_${Math.random().toString(36).slice(2)}`;
  fs.appendFileSync(file, `${name}<<${delim}\n${value}\n${delim}\n`);
}

/** 参照したページの URL を、リダイレクトを解いた元の URL にする（最大 limit 件、解けないものは落とす） */
export async function resolveSources(limit = 12): Promise<{ title: string; url: string }[]> {
  const { resolveGroundingRedirectUrl, isGroundingRedirectUrl } = await import('../resolve_grounding_urls');
  const out: { title: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const [uri, title] of [...groundingSources.entries()].slice(0, limit * 2)) {
    if (out.length >= limit) break;
    const url = await resolveGroundingRedirectUrl(uri).catch(() => undefined);
    if (!url || isGroundingRedirectUrl(url) || seen.has(url)) continue;
    seen.add(url);
    out.push({ title: title || new URL(url).hostname, url });
  }
  return out;
}
