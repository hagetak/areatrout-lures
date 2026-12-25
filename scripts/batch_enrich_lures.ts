import { GoogleGenAI, Type, Schema, ThinkingLevel } from '@google/genai';
import { createVertexGemini, flexSummary, tokenCostFactor } from '../lib/geminiFlex';
import * as fs from 'fs';
import * as path from 'path';
import {
  STATIC_LURE_TAGS,
  type Brand,
  type BrandPageContent,
  type Lure,
  type LurePageContent,
  type LureVariation,
  type ReferenceSource,
} from '../lib/types';
import { getContentFilePath, normalizeBrandPageContent, normalizeLurePageContent } from '../lib/content';
import { HUMAN_SCORE_THRESHOLD, aiScoreFeedback, scoreAiLikeness } from '../lib/articleAiScore';
import { findSecretTerms, secretTermsInstruction } from '../lib/secretTerms';
import { findSameSeriesLure, findSameSeriesLureByQuery } from '../lib/lureIdentity';
import { regenerateDocs } from './catalog_docs';
import { optimizeImage } from './image_utils';
import { resolveAmazonUrl, resolveRakutenUrl } from '../lib/affiliate';
import { SITE_NAME, normalizeReleaseDate } from '../lib/utils';
import {
  ACTION_TYPE_LABELS,
  BODY_MATERIAL_LABELS,
  BUOYANCY_LABELS,
  CATEGORY_LABELS,
  COLOR_TYPE_LABELS,
  HOOK_TYPE_LABELS,
  LIP_TYPE_LABELS,
  RETRIEVE_STYLE_LABELS,
  SWIM_RANGE_LABELS,
  TARGET_FISH_LABELS,
  WEIGHT_SYSTEM_LABELS,
} from '../lib/labels';

/** スキーマの enum はラベル表から作る（型・UI・AI の選択肢を一致させる） */
const enumOf = (table: Record<string, string>): string[] => Object.keys(table);
import {
  cleanCanonicalUrl,
  isGroundingRedirectUrl,
  resolveGroundingRedirectUrl,
  resolveReferenceSourcesList,
} from './resolve_grounding_urls';

// GitHub Actions では Vertex AI（GCP、Workload Identity 連携）で呼ぶ（GCP_PROJECT_ID を指定）。
// AI Studio の Tier 1 は入力トークンが 1 分 200 万までで、まとめて処理すると 429 で止まりやすいため、
// Vertex AI を利用してクォータ制限を緩和している。
const GCP_PROJECT_ID = process.env.GCP_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '';
const GCP_LOCATION = process.env.GCP_LOCATION || process.env.GOOGLE_CLOUD_LOCATION || 'global';
const USE_VERTEXAI = Boolean(GCP_PROJECT_ID);
// 既定は文章品質・発掘力のバランスが良い gemini-3.8-flash（最安重視なら GEMINI_MODEL=gemini-3.5-flash-lite）
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const ALLOW_MODEL_DOWNGRADE = process.env.ALLOW_MODEL_DOWNGRADE === 'true';
const HARD_MAX_ITEMS = 100;
const PERSONA_VERSION = 'area-v1-writer'; // 書き手のペルソナ（doc/writing/）と語り口の採点

const BRANDS_JSON = path.resolve('data/brands.json');
const LURES_JSON = path.resolve('data/lures.json');
const IMAGE_PERMISSIONS_JSON = path.resolve('data/image_permissions.json');
const ENRICHMENT_META_JSON = path.resolve('scripts/.enrichment-meta.json');
const EDITORIAL_PERSONA_MD = path.resolve('scripts/editorial_persona.md');

type BatchMode = 'specify' | 'discover' | 'refresh_incomplete' | 'refresh_existing';
type RefreshScope = 'lures' | 'brands' | 'both';

// --- 内部生成メタデータ管理 ---

interface EnrichmentMetaEntry {
  model: string;
  tier: number;
  personaVersion?: string;
  updatedAt: string;
}

interface EnrichmentMetaStore {
  version: number;
  brands: Record<string, EnrichmentMetaEntry>;
  lures: Record<string, EnrichmentMetaEntry>;
}

function getModelTier(model: string): number {
  const m = model.toLowerCase();
  if (m.includes('pro') || m.includes('ultra')) return 3;
  if (m.includes('lite')) return 1;
  if (m.includes('flash')) return 2;
  return 2;
}

function loadEnrichmentMeta(): EnrichmentMetaStore {
  try {
    if (!fs.existsSync(ENRICHMENT_META_JSON)) {
      return { version: 1, brands: {}, lures: {} };
    }
    const raw = JSON.parse(fs.readFileSync(ENRICHMENT_META_JSON, 'utf-8')) as Partial<EnrichmentMetaStore>;
    return {
      version: raw.version ?? 1,
      brands: raw.brands && typeof raw.brands === 'object' ? raw.brands : {},
      lures: raw.lures && typeof raw.lures === 'object' ? raw.lures : {},
    };
  } catch {
    return { version: 1, brands: {}, lures: {} };
  }
}

function saveEnrichmentMeta(meta: EnrichmentMetaStore): void {
  fs.writeFileSync(ENRICHMENT_META_JSON, `${JSON.stringify(meta, null, 2)}\n`, 'utf-8');
}

// 書き手のペルソナと文体。記事の自動生成（scripts/articles/）と同じものを使う（persona.md・style-guide.md は公開しない。無ければ Secret から）
const WRITING_GUIDE_FILES = [
  'doc/writing/persona.md',
  'doc/writing/style-guide.md',
  'doc/writing/sites/areatrout-lures.md',
].map((f) => path.resolve(f));

function loadEditorialPersona(): string {
  try {
    if (fs.existsSync(EDITORIAL_PERSONA_MD)) {
      const parts = [fs.readFileSync(EDITORIAL_PERSONA_MD, 'utf-8').trim()];
      for (const f of WRITING_GUIDE_FILES) {
        if (fs.existsSync(f)) parts.push(`--- ${path.relative(process.cwd(), f)} ---\n${fs.readFileSync(f, 'utf-8').trim()}`);
      }
      // 公開リポジトリなので、書き手のペルソナと文体ガイドはファイルに置かず Secret（環境変数）から読む
      for (const env of ['WRITING_PERSONA', 'WRITING_STYLE']) {
        const v = (process.env[env] ?? '').trim();
        if (v && !parts.some((p) => p.includes(v.slice(0, 40)))) parts.push(`--- ${env} ---\n${v}`);
      }
      return parts.join('\n\n');
    }
  } catch {
    // fallback below
  }
  return 'エリアトラウト（管理釣り場）に通い込むアングラーの視点で、公式スペックの事実と実釣での評判を自然な「です・ます」調で解説してください。';
}

const EDITORIAL_PERSONA_GUIDE = loadEditorialPersona();
const CURRENT_MODEL_TIER = getModelTier(GEMINI_MODEL);

// --- 型定義 ---

interface DiscoveryResult {
  missingBrands: string[];
  newLures: string[];
}

interface BrandGenerationResult {
  brand: Brand;
  pageContent: BrandPageContent;
}

interface LureGenerationResult {
  lure: Lure;
  pageContent: LurePageContent;
}

interface GroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

interface GroundingMetadataLike {
  groundingChunks?: GroundingChunk[];
  webSearchQueries?: string[];
}

// --- 使用トークン・概算コストトラッカー ---

const usageStats = {
  apiCalls: 0,
  promptTokens: 0,
  outputTokens: 0,
  thoughtTokens: 0,
  searchQueries: 0,
};

function recordUsage(
  usage:
    | {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
        toolUsePromptTokenCount?: number;
      }
    | undefined,
  grounding: GroundingMetadataLike | undefined
): void {
  usageStats.apiCalls += 1;
  if (usage) {
    usageStats.promptTokens += (usage.promptTokenCount || 0) + (usage.toolUsePromptTokenCount || 0);
    usageStats.outputTokens += usage.candidatesTokenCount || 0;
    usageStats.thoughtTokens += usage.thoughtsTokenCount || 0;
  }
  if (grounding?.webSearchQueries?.length) {
    usageStats.searchQueries += grounding.webSearchQueries.length;
  }
}

function getModelRatesUsdPer1M(model: string): { input: number; output: number } {
  // 概算用（実際の料金は AI Studio の料金ページで確認すること）
  if (model.includes('3.8-flash')) {
    return { input: 0.75, output: 3.75 };
  }
  if (model.includes('3.5-flash-lite')) {
    return { input: 0.3, output: 2.5 };
  }
  if (model.includes('flash-lite')) {
    return { input: 0.1, output: 0.4 };
  }
  if (model.includes('flash')) {
    return { input: 0.3, output: 2.5 };
  }
  return { input: 1.25, output: 10.0 };
}

// --- 書き手の口調の部分だけ、AI っぽさを採点する（lib/articleAiScore.ts。記事の自動生成と同じ基準） ---
// スペック・サイズ・素材などの事実の部分は採点しない（言い回しをいじって事実がぶれるのを避けるため）。
// 合格点（ENRICH_VOICE_MIN_SCORE、既定 70）に届かなければ、口調の部分だけを1回まで書き直す。
// それでも届かないものは止めずに、最後の一覧（と GitHub Actions の Summary）に残すだけ。ENRICH_VOICE_CHECK=false で切る。
const VOICE_CHECK = !/^(0|false|no)$/i.test(process.env.ENRICH_VOICE_CHECK || 'true');
const VOICE_MIN_SCORE = Number(process.env.ENRICH_VOICE_MIN_SCORE || HUMAN_SCORE_THRESHOLD) || HUMAN_SCORE_THRESHOLD;
const voiceResults: { label: string; before: number; after: number; rewritten: boolean }[] = [];

function voiceText(content: object, keys: string[]): string {
  const rec = content as Record<string, unknown>;
  return keys
    .flatMap((k) => (Array.isArray(rec[k]) ? (rec[k] as unknown[]).map(String) : typeof rec[k] === 'string' ? [rec[k] as string] : []))
    .map((t) => t.trim())
    .filter(Boolean)
    .join('\n\n');
}

async function polishVoiceFields<T extends object>(ai: GoogleGenAI, label: string, content: T, keys: string[]): Promise<T> {
  if (!VOICE_CHECK) return content;
  const rec = content as Record<string, unknown>;
  const before = scoreAiLikeness(voiceText(content, keys));
  if (before.score >= VOICE_MIN_SCORE) {
    voiceResults.push({ label, before: before.score, after: before.score, rewritten: false });
    return content;
  }
  const properties: Record<string, Schema> = {};
  for (const k of keys) {
    properties[k] = Array.isArray(rec[k]) ? { type: Type.ARRAY, items: { type: Type.STRING } } : { type: Type.STRING };
  }
  const current = Object.fromEntries(keys.map((k) => [k, rec[k]]));
  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        EDITORIAL_PERSONA_GUIDE,
        '',
        '【やること】下の JSON は、ルアー・メーカー紹介ページのうち、書き手の口調で書く部分です。AI が書いた文章に見えるので、書き手の語り口に書き直してください。',
        '- 事実（数値・スペック・素材・サイズ・ルアー名・評判の中身）は変えない。足さない。項目の数と、だいたいの文字数はそのまま。',
        '- 作り話はしない（投げた・使った・釣れた・買ったとは書かない。釣行や釣果も作らない）。評判は「〜とよく言われます」「レビューでもよく挙がるのが〜」の形。',
        '- JSON の文字列には Markdown 記号を入れない。',
        '',
        aiScoreFeedback(before),
        '',
        JSON.stringify(current, null, 2),
      ].join('\n'),
      config: {
        responseMimeType: 'application/json',
        responseSchema: { type: Type.OBJECT, properties, required: keys },
        maxOutputTokens: 4096,
      },
    });
    recordUsage(response.usageMetadata, undefined);
    const revised = JSON.parse(response.text ?? '{}') as Record<string, unknown>;
    const merged = { ...rec } as Record<string, unknown>;
    for (const k of keys) {
      const v = revised[k];
      const sameShape = Array.isArray(rec[k])
        ? Array.isArray(v) && v.length === (rec[k] as unknown[]).length && v.every((x) => typeof x === 'string' && x.trim())
        : typeof v === 'string' && v.trim().length >= String(rec[k] ?? '').length * 0.6;
      if (sameShape) merged[k] = v;
    }
    const after = scoreAiLikeness(voiceText(merged, keys));
    const better = after.score > before.score;
    voiceResults.push({ label, before: before.score, after: better ? after.score : before.score, rewritten: better });
    console.log(`  [Voice] ${label}: ${before.score} → ${after.score} 点${better ? '' : '（元のまま）'}`);
    return (better ? merged : rec) as T;
  } catch (e) {
    console.warn(`  [Voice] ${label}: 書き直しに失敗したため元のまま（${String((e as Error)?.message ?? e).slice(0, 120)}）`);
    voiceResults.push({ label, before: before.score, after: before.score, rewritten: false });
    return content;
  }
}

/** 書き手の名前・ブログなどが入った本文は書き出さない（語そのものはログに出さない） */
function assertNoSecretTerms(label: string, content: unknown): void {
  if (findSecretTerms(JSON.stringify(content)).length) {
    throw new Error(`${label}: 書き手の名前・ブログなど、出してはいけない語が入ったため本文を書き出しませんでした`);
  }
}

function logVoiceSummary(): void {
  if (!VOICE_CHECK || !voiceResults.length) return;
  const misses = voiceResults.filter((r) => r.after < VOICE_MIN_SCORE);
  const lines = [
    `### 口調の部分の AI っぽさ（合格 ${VOICE_MIN_SCORE} 点）`,
    `- 採点 ${voiceResults.length} 件、書き直し ${voiceResults.filter((r) => r.rewritten).length} 件、合格点に届かなかったもの ${misses.length} 件`,
    ...misses.map((r) => `  - ${r.label}: ${r.before} → ${r.after} 点`),
  ];
  console.log(`\n${lines.join('\n')}`);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

function logUsageSummary(): void {
  logVoiceSummary();
  const rates = getModelRatesUsdPer1M(GEMINI_MODEL);
  const inputCostUsd = (usageStats.promptTokens / 1_000_000) * rates.input;
  const outputCostUsd = ((usageStats.outputTokens + usageStats.thoughtTokens) / 1_000_000) * rates.output;
  const totalUsd = (inputCostUsd + outputCostUsd) * tokenCostFactor();
  const totalJpy = totalUsd * 155;

  const backendLabel = USE_VERTEXAI
    ? `Vertex AI (project=${GCP_PROJECT_ID}, location=${GCP_LOCATION})`
    : 'Google AI Studio (Default Auth)';
  console.log('\n--- Gemini API 利用サマリー ---');
  console.log(`Backend: ${backendLabel} / Model: ${GEMINI_MODEL}`);
  console.log(`API呼び出し回数: ${usageStats.apiCalls}`);
  console.log(
    `Tokens: input=${usageStats.promptTokens.toLocaleString()}, output=${usageStats.outputTokens.toLocaleString()}, thoughts=${usageStats.thoughtTokens.toLocaleString()}`
  );
  console.log(`Google Searchクエリ数: ${usageStats.searchQueries}`);
  if (flexSummary()) console.log(flexSummary());
  console.log(`概算トークン費用: $${totalUsd.toFixed(4)} (約 ¥${totalJpy.toFixed(2)})`);
}

// --- 1. Gemini 出力スキーマ定義 ---

const discoverySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    missingBrands: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '発見したエリアトラウト用ルアーのうち、既存メーカーリストに未登録のメーカー名',
    },
    newLures: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '既存ルアーリストに未登録のエリアトラウト（管理釣り場）向けルアー（スプーン・クランク・ミノー・メタルバイブ・ボトムプラグ等）の「メーカー名 + シリーズ名」の配列',
    },
  },
  required: ['missingBrands', 'newLures'],
};

const brandOutputSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    brand: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: '小文字ケバブケースID (例: smith, duo, ito-craft, palms)' },
        name: { type: Type.STRING, description: '公式英語/アルファベット表記' },
        nameJa: { type: Type.STRING, description: '日本語表記' },
        country: { type: Type.STRING, description: '2文字国コード (JP, FI, US, SE 等)' },
        website: { type: Type.STRING, description: '公式サイトの短い正規URL' },
        description: { type: Type.STRING, description: 'メーカーの特徴説明（200〜300文字・meta description兼用）' },
        priceRange: { type: Type.STRING, enum: ['entry', 'mid', 'high', 'premium'] },
        materials: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: ['plastic', 'balsa', 'wood', 'resin', 'metal'] },
        },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'メーカーの特色タグ2〜4個（例: 国産メーカー, エリア専門, スプーン定番, クランク定番, ボトム系, トーナメント, コスパ優秀）',
        },
        slug: { type: Type.STRING, description: 'idと同じ小文字ケバブケース' },
      },
      required: ['id', 'name', 'country', 'website', 'description', 'priceRange', 'slug'],
    },
    pageContent: {
      type: Type.OBJECT,
      properties: {
        overviewParagraph: {
          type: Type.STRING,
          description: '「〇〇とは」セクションの解説文（350〜450文字。メーカーの歴史、エリアトラウトシーンでの立ち位置を自然な日本語で解説）',
        },
        features: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              detail: { type: Type.STRING, description: '具体的な強み・設計思想を100〜150文字程度で解説' },
            },
            required: ['title', 'detail'],
          },
          description: '主な特徴3〜5項目',
        },
        lineupGuide: {
          type: Type.STRING,
          description: '代表シリーズの住み分け（スプーン・クランク・ミノー・ボトム系、ウエイト・泳層別）と選び方（250〜350文字）',
        },
        reputationSummary: {
          type: Type.STRING,
          description: 'エリアアングラーの間でのリアルな評判（評価されている点と注意点・入手性など、250〜350文字）',
        },
        faqs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
            required: ['question', 'answer'],
          },
          description: '購入検討者がよく調べる疑問と回答3〜4項目',
        },
      },
      required: ['overviewParagraph', 'features', 'lineupGuide', 'reputationSummary', 'faqs'],
    },
  },
  required: ['brand', 'pageContent'],
};

const lureOutputSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    lure: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING, description: 'brandId-lure-slug 形式の小文字ケバブケース (例: forest-miu, valkein-hi-burst)' },
        brandId: { type: Type.STRING, description: 'brands.jsonのidと一致させる小文字ケバブケース' },
        name: { type: Type.STRING, description: '英語/アルファベット名' },
        nameJa: { type: Type.STRING, description: '日本語名（カタカナ等）' },
        category: {
          type: Type.STRING,
          enum: enumOf(CATEGORY_LABELS),
          description: 'spoon=スプーン, crank=クランク・シャッド系, minnow=ミノー（ジョイント含む）, vibration=メタルバイブ・樹脂バイブ, bottom=ボトム専用プラグ, topwater=トップ, other=ニョロ系など',
        },
        buoyancy: { type: Type.STRING, enum: enumOf(BUOYANCY_LABELS), description: 'スプーン・メタルバイブは sinking' },
        bodyMaterial: { type: Type.STRING, enum: enumOf(BODY_MATERIAL_LABELS) },
        targetFish: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: enumOf(TARGET_FISH_LABELS) },
          description: '基本は rainbow。イロモノ狙いの記載がある場合のみ brown / iwana / yamame / tiger、大型狙いは donaldson',
        },
        actionType: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: enumOf(ACTION_TYPE_LABELS) },
        },
        lipType: { type: Type.STRING, enum: enumOf(LIP_TYPE_LABELS) },
        weightSystem: {
          type: Type.STRING,
          enum: enumOf(WEIGHT_SYSTEM_LABELS),
        },
        swimRange: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: enumOf(SWIM_RANGE_LABELS) },
          description: '得意な泳層（表層 surface / 表層直下〜上層 shallow / 中層 mid / 深場 deep / ボトム bottom）',
        },
        retrieveStyle: {
          type: Type.ARRAY,
          items: { type: Type.STRING, enum: enumOf(RETRIEVE_STYLE_LABELS) },
        },
        hookType: { type: Type.STRING, enum: enumOf(HOOK_TYPE_LABELS), description: '標準装備フックの種類（公式に明記がある場合のみ）' },
        barbless: { type: Type.BOOLEAN, description: '標準フックがバーブレスと公式に明記されている場合のみ true（不明なら省略）' },
        releaseDate: {
          type: Type.STRING,
          description: '発売日（YYYY-MM-DD または YYYY-MM 形式。月日まで不明な場合は省略し releaseYear のみ設定）',
        },
        releaseYear: { type: Type.NUMBER, description: '発売年（YYYY。releaseDate が判明している場合はその年と一致。不明な場合は省略）' },
        referencePriceJpy: { type: Type.NUMBER, description: '代表モデルの参考定価・税込目安（円）' },
        officialProductUrl: {
          type: Type.STRING,
          description: '公式サイトの当該製品ページの短い正規URL（不明またはリダイレクトURLのみの場合は空文字）',
        },
        slug: { type: Type.STRING, description: 'idと同じ小文字ケバブケース' },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            `表示バッジ・クイック絞り込み用の静的タグ（なお「新作」は発売日から1年以内をフロントエンドで動的判定するため出力しないこと）。公式説明や実績で明確な強みがある場合のみ次の候補から0〜3個付与（該当なしは空配列 []）: ${STATIC_LURE_TAGS.join(', ')}`,
        },
        variations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: '例: 1.6g, 2.4g（スプーン）, 30F, 30SS, MR, DR（プラグ）' },
              lengthMm: { type: Type.NUMBER, description: '全長 (mm)。スプーンなどで公式に記載が無い場合は省略（推測しない）' },
              weightG: { type: Type.NUMBER, description: '自重 (g)' },
              buoyancy: {
                type: Type.STRING,
                enum: enumOf(BUOYANCY_LABELS),
              },
              depthRange: { type: Type.STRING, description: '潜行深度 (例: 約0.6m, 最大約1.2m)' },
              hookSize: { type: Type.STRING, description: '標準フック (例: #6, VANFOOK SP-21F #8)' },
              ringSize: { type: Type.STRING, description: '標準リングサイズ (例: #1)' },
              priceJpy: { type: Type.NUMBER, description: '税込定価目安（円）' },
              releaseDate: {
                type: Type.STRING,
                description: 'バリエーション固有の発売日（追加サイズ等がある場合のみ YYYY-MM-DD または YYYY-MM）',
              },
            },
            required: ['name', 'weightG'],
          },
        },
        colors: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING, description: 'カラー名 (例: 赤金, オリーブ, 蛍光ピンク, ピンクGLOW)' },
              code: { type: Type.STRING, description: '公式カラーコード（任意）' },
              colorType: {
                type: Type.STRING,
                enum: enumOf(COLOR_TYPE_LABELS),
                description: 'metallic=金銀・メッキ, appeal=蛍光・派手, natural=クリア・パール, dark=茶・オリーブ・黒などの地味系, pellet=ペレット系, glow=グロー（蓄光）',
              },
            },
            required: ['name', 'colorType'],
          },
          description: 'メーカー公式の通常ラインナップのカラーをすべて（釣具店オリジナル・限定カラーは含めない）。全色を確認できない場合は確認できた分のみ',
        },
      },
      required: ['id', 'brandId', 'name', 'category', 'buoyancy', 'bodyMaterial', 'targetFish', 'slug', 'variations'],
    },
    pageContent: {
      type: Type.OBJECT,
      properties: {
        catchHeadline: { type: Type.STRING, description: 'SEOを意識したH2見出し用キャッチコピー（45文字以内）' },
        overviewParagraph: {
          type: Type.STRING,
          description: '公式スペックの事実をベースに、エリアでのローテーション上の立ち位置と魅力をアングラー目線で語る総評（350〜500文字）',
        },
        swimAndActionReview: {
          type: Type.STRING,
          description: '泳ぎの質（ウォブリング/ローリング/ウォブンロール等）、巻き速度ごとの動きの変化、デッドスローでの安定性、レンジキープ力を具体的に解説（350〜450文字）',
        },
        castAndFieldHandling: {
          type: Type.STRING,
          description: 'キャスタビリティ・飛距離、沈下速度とカウントダウンでのレンジの刻み方、ポンド/ストリームエリアでの使い分け、ロッド角度の付け方（220〜320文字）',
        },
        sizeAndColorGuide: {
          type: Type.STRING,
          description: 'ウエイト・サイズ展開の使い分けと、放流直後〜スレた時間帯のカラーローテーション（金・派手系 → 地味系・クリア・グロー等）の目安（220〜320文字）',
        },
        suitableFields: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '相性の良いシチュエーション（3〜4点。例: 放流直後の表層：強いアピールで群れを引き寄せる / 日中のスレた中層：弱波動で口を使わせる）',
        },
        recommendedFor: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'こんなアングラーにおすすめ（具体的なスタイルベースで3〜5点）',
        },
        cautions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: '購入前の注意点・向いていない場面（デメリットも正直に2〜3点）',
        },
        faqs: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              answer: { type: Type.STRING },
            },
            required: ['question', 'answer'],
          },
          description: '検索意図の強いよくある質問と回答（フックの交換・バーブレス対応、定番他機種との比較、ウエイトの選び方等、3〜4問）',
        },
      },
      required: [
        'catchHeadline',
        'overviewParagraph',
        'swimAndActionReview',
        'castAndFieldHandling',
        'sizeAndColorGuide',
        'suitableFields',
        'recommendedFor',
        'cautions',
        'faqs',
      ],
    },
  },
  required: ['lure', 'pageContent'],
};

// --- 2. 文字列正規化・サニタイズ・JSONパースヘルパー ---

function toKebabSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeLookupKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function extractReferenceSources(chunks: GroundingChunk[] | undefined): Promise<ReferenceSource[]> {
  if (!chunks || chunks.length === 0) return [];
  const seenRaw = new Set<string>();
  const rawCandidates: ReferenceSource[] = [];

  for (const chunk of chunks) {
    const uri = chunk.web?.uri?.trim();
    const title = chunk.web?.title?.trim();
    if (!uri || !title || !uri.startsWith('http') || seenRaw.has(uri)) continue;
    seenRaw.add(uri);
    rawCandidates.push({ title, url: uri });
    if (rawCandidates.length >= 12) break;
  }

  return resolveReferenceSourcesList(rawCandidates, 5);
}

function parseJsonSafely<T>(rawText: string | undefined, contextLabel: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`[${contextLabel}] Gemini returned empty JSON response.`);
  }
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    const head = cleaned.slice(0, 160).replace(/\s+/g, ' ');
    const tail = cleaned.slice(-160).replace(/\s+/g, ' ');
    throw new Error(
      `[${contextLabel}] JSON parse failed (length=${cleaned.length}): ${
        err instanceof Error ? err.message : String(err)
      } | head="${head}..." | tail="...${tail}"`
    );
  }
}

function sanitizeOfficialUrl(url: string | undefined): string | undefined {
  const trimmed = url?.trim();
  if (!trimmed || !trimmed.startsWith('http')) return undefined;
  const cleaned = cleanCanonicalUrl(trimmed);
  if (isGroundingRedirectUrl(cleaned) || cleaned.length > 300) {
    return undefined;
  }
  return cleaned;
}

async function resolveOfficialUrl(url: string | undefined): Promise<string | undefined> {
  const trimmed = url?.trim();
  if (!trimmed || !trimmed.startsWith('http')) return undefined;
  if (isGroundingRedirectUrl(trimmed)) {
    const resolved = await resolveGroundingRedirectUrl(trimmed);
    return sanitizeOfficialUrl(resolved);
  }
  return sanitizeOfficialUrl(trimmed);
}

function isGemini3OrNewer(model: string): boolean {
  return /^gemini-[3-9]/i.test(model);
}

function supportsMinimalThinking(model: string): boolean {
  const m = model.toLowerCase();
  return m.includes('lite') || m.includes('3.6-flash') || m.includes('3-flash');
}

function resolveThinkingLevel(model: string, requested?: ThinkingLevel): ThinkingLevel {
  const defaultLevel = supportsMinimalThinking(model) ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  const level = requested ?? defaultLevel;
  if (level === ThinkingLevel.MINIMAL && !supportsMinimalThinking(model)) {
    return ThinkingLevel.LOW;
  }
  return level;
}

// --- 3. Gemini 構造化データ取得（単一呼び出し優先＋2段階フォールバック） ---

async function generateGroundedStructuredData<T>(
  ai: GoogleGenAI,
  params: {
    contextLabel: string;
    singlePassPrompt: string;
    researchPrompt: string;
    extractionPrompt: string;
    schema: Schema;
    maxOutputTokens?: number;
    thinkingLevel?: ThinkingLevel;
    modelOverride?: string;
  }
): Promise<{ data: T; referenceSources: ReferenceSource[] }> {
  const model = params.modelOverride || GEMINI_MODEL;
  const maxOutputTokens = params.maxOutputTokens ?? 4096;
  const thinkingLevel = resolveThinkingLevel(model, params.thinkingLevel);
  const thinkingConfig = isGemini3OrNewer(model)
    ? { thinkingLevel, includeThoughts: false }
    : undefined;

  // Gemini 3系は Search Grounding + Structured Output 単一呼び出し優先
  if (isGemini3OrNewer(model)) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.singlePassPrompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: 'application/json',
          responseSchema: params.schema,
          maxOutputTokens,
          ...(thinkingConfig ? { thinkingConfig } : {}),
        },
      });

      const candidate = response.candidates?.[0];
      const grounding = candidate?.groundingMetadata as GroundingMetadataLike | undefined;
      recordUsage(response.usageMetadata, grounding);

      if (candidate?.finishReason === 'MAX_TOKENS') {
        throw new Error(`[${params.contextLabel}] Single-pass output hit maxOutputTokens (${maxOutputTokens}).`);
      }

      const data = parseJsonSafely<T>(response.text, params.contextLabel);
      const referenceSources = await extractReferenceSources(grounding?.groundingChunks);
      return { data, referenceSources };
    } catch (err) {
      console.warn(
        `[Fallback -> 2-Pass] ${params.contextLabel}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // 2段階パイプライン（Gemini 2.5系・フォールバック用）
  const searchResponse = await ai.models.generateContent({
    model,
    contents: params.researchPrompt,
    config: {
      tools: [{ googleSearch: {} }],
      maxOutputTokens: 3200,
      ...(thinkingConfig ? { thinkingConfig } : {}),
    },
  });

  const searchCandidate = searchResponse.candidates?.[0];
  const grounding = searchCandidate?.groundingMetadata as GroundingMetadataLike | undefined;
  recordUsage(searchResponse.usageMetadata, grounding);

  const researchText = (searchResponse.text || '').trim().slice(0, 8000);
  const referenceSources = await extractReferenceSources(grounding?.groundingChunks);
  const safeRefLines = referenceSources
    .filter((r) => !isGroundingRedirectUrl(r.url) && r.url.length <= 200)
    .map((r) => `- ${r.title}: ${r.url}`);

  const structuredResponse = await ai.models.generateContent({
    model,
    contents: [
      params.extractionPrompt,
      '',
      '--- Web検索による調査結果 ---',
      researchText,
      safeRefLines.length > 0 ? `\n--- 参照URL一覧 ---\n${safeRefLines.join('\n')}` : '',
    ].join('\n'),
    config: {
      responseMimeType: 'application/json',
      responseSchema: params.schema,
      maxOutputTokens,
      ...(thinkingConfig ? { thinkingConfig } : {}),
    },
  });

  recordUsage(structuredResponse.usageMetadata, undefined);
  const data = parseJsonSafely<T>(structuredResponse.text, `${params.contextLabel}:2pass`);
  return { data, referenceSources };
}

// --- 3.5. メーカー画像掲載許可管理（公式画像の無断転載防止） ---

export type ImagePermissionStatus = 'allowed' | 'denied' | 'pending' | 'unrequested';

export interface ImagePermission {
  status: ImagePermissionStatus;
  date?: string | null;
  conditions?: string | null;
  notes?: string | null;
}

export type ImagePermissionsMap = Record<string, ImagePermission>;

/**
 * メーカーの画像掲載許可ファイル（data/image_permissions.json）を読み込む。
 * AI はこのファイルに書き込まない（手作業・オーナー管理）。
 */
export function loadImagePermissions(filePath = IMAGE_PERMISSIONS_JSON): ImagePermissionsMap {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    if (raw && typeof raw === 'object') {
      const result: ImagePermissionsMap = {};
      for (const [key, val] of Object.entries(raw)) {
        if (key.startsWith('$')) continue;
        if (val && typeof val === 'object' && 'status' in val) {
          result[key] = val as ImagePermission;
        }
      }
      return result;
    }
  } catch (err) {
    console.warn(`[ImagePermissions] 許諾ファイルの読み込みに失敗しました: ${err}`);
  }
  return {};
}

/**
 * 対象メーカーの画像掲載が許可されているか判定する。
 * status が 'allowed' の場合のみ true を返す。
 */
export function isImagePermissionGranted(
  brandId: string | undefined,
  permissions?: ImagePermissionsMap
): boolean {
  if (!brandId) return false;
  const perms = permissions ?? loadImagePermissions();
  const entry = perms[brandId];
  return entry?.status === 'allowed';
}

// --- 4. 公式画像（OGP / アイコン等）の自動取得ヘルパー ---

function isSameAsOtherImage(data: Buffer, fullPath: string): boolean {
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) return false;
  return fs
    .readdirSync(dir)
    .map((name) => path.join(dir, name))
    .some((other) => other !== fullPath && fs.statSync(other).size === data.length && fs.readFileSync(other).equals(data));
}

export async function tryDownloadOfficialImage(
  pageUrl: string | undefined,
  saveRelPath: string,
  allowIconFallback = false,
  brandId?: string,
  permissions?: ImagePermissionsMap
): Promise<string | undefined> {
  if (!pageUrl || !pageUrl.startsWith('http')) return undefined;
  if (brandId && !isImagePermissionGranted(brandId, permissions)) {
    console.log(`  [Image] ${brandId}: メーカーの画像掲載許可がないためスキップします`);
    return undefined;
  }
  const ua =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
  try {
    const res = await fetch(pageUrl, {
      headers: { 'User-Agent': ua },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return undefined;

    const html = await res.text();
    const candidates: string[] = [];

    const pushMatch = (regex: RegExp) => {
      const m = html.match(regex);
      if (m?.[1]) candidates.push(m[1].trim());
    };

    pushMatch(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    pushMatch(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    pushMatch(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
    pushMatch(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);

    if (allowIconFallback) {
      pushMatch(/<link[^>]+rel=["']apple-touch-icon[^"']*["'][^>]+href=["']([^"']+)["']/i);
      pushMatch(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']apple-touch-icon[^"']*["']/i);
      pushMatch(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]+href=["']([^"']+)["']/i);
    }

    for (const rawCandidate of Array.from(new Set(candidates))) {
      try {
        const imgUrl = new URL(rawCandidate, pageUrl).toString();
        const imgRes = await fetch(imgUrl, {
          headers: { 'User-Agent': ua },
          signal: AbortSignal.timeout(8000),
        });
        if (!imgRes.ok) continue;

        const contentType = (imgRes.headers.get('content-type') || '').toLowerCase();
        if (
          !contentType.startsWith('image/') ||
          contentType.includes('x-icon') ||
          contentType.includes('vnd.microsoft.icon')
        ) {
          continue;
        }

        const buffer = Buffer.from(await imgRes.arrayBuffer());
        if (buffer.length < 1024) continue;

        // 原寸のまま保存しない（数 MB の画像や、拡張子と形式の不一致を防ぐ）
        const fullPath = path.resolve('public', saveRelPath.replace(/^\//, ''));
        const optimized = await optimizeImage(buffer, allowIconFallback ? 'brand' : 'lure', fullPath);
        // 他のルアー・メーカーと同じ画像は、製品画像ではなくサイト共通の OGP 画像なので使わない
        if (isSameAsOtherImage(optimized, fullPath)) {
          console.log(`  [Image] ${saveRelPath}: 他と同じ画像（サイト共通の OGP 画像）のため保存しません`);
          continue;
        }
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, optimized);
        return imgUrl;
      } catch {
        continue;
      }
    }

    return undefined;
  } catch {
    return undefined;
  }
}

// --- 5. 詳細ページ本文（data/content/*.json）の書き出し ---
// 本文はデータとして保存し、app/{lures,brands}/[slug]/page.tsx の固定コンポーネントで描画する。
// LLM の出力をコード（TSX）として書き出さないため、生成文がコードとして実行されることはない。

function writeContentJson(section: 'lures' | 'brands', slug: string, content: unknown): void {
  const filePath = getContentFilePath(section, slug);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(content, null, 2)}\n`, 'utf-8');
}

// --- 6. Discover / メーカー / ルアーエンリッチ処理 ---

interface DiscoveryAngle {
  id: string;
  label: string;
  focusInstruction: string;
  searchHints: string;
}

const DISCOVERY_ANGLES: DiscoveryAngle[] = [
  {
    id: 'area-spoons',
    label: 'エリア定番スプーン（マイクロ〜3g台）',
    focusInstruction:
      'エリアトラウト（管理釣り場）で定番・高実績のスプーン（Rodio Craft ノア / ノアJr / スーパーノア、Forest、ValkeIN、NORIES 鱒玄人、ALFRED、Mukai、DAIWA PRESSO、SHIMANO Cardiff、IVYLINE、Smith、Neo Style、Tict 等）のうち未登録モデルを発掘してください。0.3g〜1g前後のマイクロスプーン、ボトム用スプーンも対象です。',
    searchHints:
      '検索の切り口例: 「エリアスプーン 定番 おすすめ」「管釣り マイクロスプーン」「ロデオクラフト ノア」「ボトムスプーン エリア」',
  },
  {
    id: 'area-cranks',
    label: 'エリアクランク（F / SS / MR / DR / シャロー）',
    focusInstruction:
      'エリアトラウト用クランク（マイクロクランク、デッドスロー用クランク、シンキングクランク、ディープクランク、シャッド系）の定番・人気モデル（Rodio Craft モカ、Mukai ザンム / スマッシュ、ValkeIN クーガ / ヘイズ、Timon ちびパニクラ、DAIWA プレッソ、Jackall、ZIPBAITS、Lucky Craft 等）のうち未登録モデルを発掘してください。',
    searchHints:
      '検索の切り口例: 「エリアクランク おすすめ」「管釣り クランク デッドスロー」「ロデオクラフト モカ」「ムカイ ザンム」',
  },
  {
    id: 'area-minnows',
    label: 'エリア専用ミノー（シングルフック標準モデル優先）',
    focusInstruction:
      'エリアトラウト専用設計のミノー（ストップ&ゴー・トゥイッチ用、ダートでイロモノ（ヤマメ・イワナ・ブラウン・タイガー）を狙うミノー、ボトムミノー、ジョイントミノー）を発掘してください。テールワンフックなどシングルフックを標準装備したモデルを優先してください。ネイティブ用ミノーは、エリア専用チューン（エリアモデル）が出ているものだけを対象にします。',
    searchHints:
      '検索の切り口例: 「エリアミノー シングルフック」「管釣り ミノー イロモノ」「エリア イワナ ミノー トゥイッチ」「エリア ボトムミノー」「エリアチューン ミノー」',
  },
  {
    id: 'area-vibes-bottom',
    label: 'メタルバイブ・ボトムプラグ・トップ',
    focusInstruction:
      'エリアトラウト用のメタルバイブ（ALFRED ギロチン、ValkeIN ヴァルキャノン、Timon クロボール等）、ボトム専用プラグ（ボトム系ルアー、ダート系）、トップウォーター、ニョロ系プラグのうち未登録モデルを発掘してください。',
    searchHints:
      '検索の切り口例: 「エリア メタルバイブ」「管釣り ボトム ルアー」「エリアトラウト トップウォーター」「ニョロ系 ルアー エリア」',
  },
  {
    id: 'new-releases',
    label: '新作・話題のエリアトラウトルアー（直近2年）',
    focusInstruction:
      '直近2年以内に新発売またはリニューアルされたエリアトラウト（管理釣り場）用ルアーの新作を優先して発掘してください。',
    searchHints:
      '検索の切り口例: 「エリアトラウト 新製品」「管釣り 新作 ルアー」「トラウトキング 新作」',
  },
];

function pickDiscoveryAngles(limit: number): DiscoveryAngle[] {
  const pool = [...DISCOVERY_ANGLES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const angleCount = limit >= 15 ? pool.length : Math.min(3, pool.length);
  return pool.slice(0, angleCount);
}

async function discoverNewLures(
  ai: GoogleGenAI,
  brandsData: { brands: Brand[] },
  luresData: { lures: Lure[] },
  limit: number
): Promise<DiscoveryResult> {
  const selectedAngles = pickDiscoveryAngles(limit);
  const perAngleQuota = Math.max(3, Math.ceil(limit / selectedAngles.length) + 2);

  console.log(
    `[Discovery] Searching across ${selectedAngles.length} angles (target=${limit}): ${selectedAngles
      .map((a) => a.label)
      .join(' / ')}`
  );

  const existingBrandNames = brandsData.brands.map((b) => `${b.name} (${b.id})`).join(', ');
  const existingLureNames = luresData.lures.map((l) => `${l.brandId} ${l.name}`).join(', ');

  const angleResults = await Promise.allSettled(
    selectedAngles.map(async (angle) => {
      const prompt = [
        `【調査テーマ: ${angle.label}】`,
        angle.focusInstruction,
        angle.searchHints,
        '',
        `Web検索を活用し、下記の「既存ルアーリスト」に**まだ含まれていない**実在のエリアトラウト（管理釣り場）向けルアーを最大 ${perAngleQuota} 件ピックアップしてください。`,
        '',
        '厳守ルール:',
        '- 対象はエリアトラウト向けのスプーン・クランク・ミノー・メタルバイブ・ボトムプラグ・トップ・ニョロ系プラグ。スピナー・ワーム・フライ・ジグヘッドは含めない。',
        '- **メーカーの通常ラインナップ品のみ**。釣具店オリジナル・限定カラーだけの製品やコラボ限定品は含めないこと。',
        '- ネイティブ（渓流・湖）専用ルアーは含めない（エリア専用チューン・エリアモデルがあるものはそのモデル名で可）。',
        `- newLures は最大 ${perAngleQuota} 件、重複なし。「メーカー名 シリーズ名」の簡潔な正規名称にすること（1.6g / 30SS 等のウエイト・サイズ枝番は付けずシリーズ単位で表記）。`,
        '- 既存メーカーリストに含まれているメーカー（表記ゆれ含む）は missingBrands に含めないこと。',
        '- 既存ルアーリストに含まれているシリーズは newLures に含めないこと。',
        '- 実在しない架空の製品名は絶対に出力しないこと。',
        '',
        '【既存メーカーリスト】',
        existingBrandNames || '(なし)',
        '',
        '【既存ルアーリスト】',
        existingLureNames || '(なし)',
      ].join('\n');

      const { data } = await generateGroundedStructuredData<DiscoveryResult>(ai, {
        contextLabel: `Discovery:${angle.id}`,
        singlePassPrompt: prompt,
        researchPrompt: prompt,
        extractionPrompt: `上記の調査結果から missingBrands と newLures（最大${perAngleQuota}件・エリアトラウト用ルアーのみ）を指定スキーマのJSONで抽出してください。`,
        schema: discoverySchema,
        maxOutputTokens: 2048,
        thinkingLevel: ThinkingLevel.LOW,
      });

      console.log(
        `  [Discovery:${angle.id}] found lures=${data.newLures?.length || 0}, brands=${data.missingBrands?.length || 0}`
      );
      return data;
    })
  );

  const existingBrandKeys = new Set(
    brandsData.brands.flatMap((b) => [
      normalizeLookupKey(b.id),
      normalizeLookupKey(b.name),
      ...(b.nameJa ? [normalizeLookupKey(b.nameJa)] : []),
    ])
  );
  const existingLureKeys = new Set(
    luresData.lures.flatMap((l) => [
      normalizeLookupKey(l.id),
      normalizeLookupKey(`${l.brandId}${l.name}`),
      normalizeLookupKey(l.name),
    ])
  );

  const missingBrandBuckets: string[][] = [];
  const lureBuckets: string[][] = [];

  for (const res of angleResults) {
    if (res.status === 'fulfilled') {
      missingBrandBuckets.push((res.value.missingBrands || []).map((s) => s.trim()).filter(Boolean));
      lureBuckets.push((res.value.newLures || []).map((s) => s.trim()).filter(Boolean));
    } else {
      console.warn(
        `⚠️ [Discovery angle failed]: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`
      );
    }
  }

  const seenBrands = new Set<string>();
  const missingBrands: string[] = [];
  const maxBrandLen = Math.max(0, ...missingBrandBuckets.map((b) => b.length));
  for (let i = 0; i < maxBrandLen; i++) {
    for (const bucket of missingBrandBuckets) {
      const name = bucket[i];
      if (!name) continue;
      const key = normalizeLookupKey(name);
      if (!key || existingBrandKeys.has(key) || seenBrands.has(key)) continue;
      seenBrands.add(key);
      missingBrands.push(name);
    }
  }

  const seenLures = new Set<string>();
  const newLures: string[] = [];
  const maxLureLen = Math.max(0, ...lureBuckets.map((b) => b.length));
  for (let i = 0; i < maxLureLen && newLures.length < limit; i++) {
    for (const bucket of lureBuckets) {
      if (newLures.length >= limit) break;
      const name = bucket[i];
      if (!name) continue;
      const key = normalizeLookupKey(name);
      if (!key || existingLureKeys.has(key) || seenLures.has(key)) continue;
      // サイズ枝番違い・ブランド名の重複などの表記ゆれで、既存シリーズと同じものは除く
      const sameSeries = findSameSeriesLureByQuery(name, luresData.lures, brandsData.brands);
      if (sameSeries) {
        console.log(`  [Discovery] skip "${name}" (既存シリーズ ${sameSeries.slug} と同一とみなす)`);
        continue;
      }
      seenLures.add(key);
      newLures.push(name);
    }
  }

  return { missingBrands, newLures };
}

const inFlightBrands = new Map<string, Promise<Brand>>();

async function enrichBrand(
  ai: GoogleGenAI,
  brandQuery: string,
  brandsData: { brands: Brand[] },
  enrichmentMeta: EnrichmentMetaStore,
  preferredBrandId?: string
): Promise<Brand> {
  const lockKey = preferredBrandId || toKebabSlug(brandQuery);
  const existingPromise = inFlightBrands.get(lockKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async () => {
    console.log(`[Brand] Processing: ${brandQuery}`);

    const existingSummary = brandsData.brands.map((b) => `${b.id}:${b.name}`).join(', ');

    const writingStyle = [
      EDITORIAL_PERSONA_GUIDE,
      '',
      '【語り口（書き手の文体を多めに）】',
      '- ページ全体を、書き手の語り口（一人称「私」、です・ます、正直で少し自虐、生活の場面で語る）で書くこと。AIの解説記事ではなく、本人がスペックと評判を調べてまとめたページに読めるようにする。',
      '- 事実（スペック・数値・素材・サイズ・メーカーの経歴）は、調べた内容のとおり事実ベースで正確に書く。口調は付けてよいが、数字や事実を盛らない。',
      '- データ・スペック・評判から推測できること（どんな人・どんな場面に向くか、おすすめのポイント、迷う人への助言、気をつけたい点）は遠慮せず言い切り、根拠を1つ添える。各項目で「私なら〜」「正直〜」「〜だと見ています」などの見立てを積極的に入れる。',
      '- 作り話はしない。「投げた」「使った」「釣れた」「買った」「〇年使い込んだ」とは書かない。釣行・釣果・川の名前も作らない。評判は「〜とよく言われます」「レビューでもよく挙がるのが〜」の形で書く。',
      secretTermsInstruction(),
      '- JSON の文字列には Markdown 記号（**、#、- など）を入れない。',
      '',
      '【メーカー解説ページ向けの記事要件】',
      '- エリアトラウト（管理釣り場）分野におけるメーカーの強み、代表シリーズ（スプーン・クランク・ミノー・ボトム系）の住み分け、実釣での評判、よくある質問を1,500〜2,000文字程度でまとめること。',
    ].join('\n');

    const constraints = [
      '制約:',
      '- id と slug は同一の小文字ケバブケース (a-z0-9-) にすること。',
      preferredBrandId ? `- id と slug は "${preferredBrandId}" を使用すること。` : '',
      `- 既存メーカーに該当する場合は既存IDに一致させること: ${existingSummary}`,
      '- materials は plastic / balsa / wood / resin / metal のみ、priceRange は entry / mid / high / premium のみ使用すること。',
      '- website はメーカー公式の短い正規URLのみ出力すること。',
    ]
      .filter(Boolean)
      .join('\n');

    const { data: parsed, referenceSources } = await generateGroundedStructuredData<BrandGenerationResult>(ai, {
      contextLabel: `Brand:${brandQuery}`,
      singlePassPrompt: [
        `エリアトラウトルアーメーカー「${brandQuery}」について、公式サイトおよびエリアアングラーの評判をWeb検索で調査し、指定スキーマのJSONを生成してください。`,
        writingStyle,
        constraints,
      ].join('\n'),
      researchPrompt: [
        `エリアトラウトルアーメーカー「${brandQuery}」について、公式サイト正規URL、国コード、価格帯、主要素材（メタル/インジェクション等）、エリア向けの代表ラインナップ（スプーン・クランク・ミノー・バイブ・ボトム系）と特徴、アングラーからの評判を詳しく調査してください。`,
      ].join('\n'),
      extractionPrompt: [
        `エリアトラウトルアーメーカー「${brandQuery}」の調査結果をもとに、指定スキーマのJSONを生成してください。`,
        writingStyle,
        constraints,
      ].join('\n'),
      schema: brandOutputSchema,
      maxOutputTokens: 6144,
    });

    const normalizedSlug = toKebabSlug(preferredBrandId || parsed.brand.slug || parsed.brand.id || brandQuery);
    const idx = brandsData.brands.findIndex((b) => b.id === normalizedSlug);
    const existingBrand = idx >= 0 ? brandsData.brands[idx] : undefined;
    const sanitizedWebsite =
      (await resolveOfficialUrl(parsed.brand.website)) ||
      (await resolveOfficialUrl(existingBrand?.website)) ||
      '';

    const newBrand: Brand = {
      ...parsed.brand,
      id: normalizedSlug,
      slug: normalizedSlug,
      website: sanitizedWebsite,
      lastUpdatedAt: new Date().toISOString(),
      ...(referenceSources.length > 0 ? { referenceSources } : {}),
    };

    const logoRelPath = `/images/brands/${newBrand.id}.png`;
    let fetchedLogoUrl: string | undefined;
    if (!isImagePermissionGranted(newBrand.id)) {
      console.log(`  [Image] ${newBrand.id}: メーカーの掲載許可がないためロゴ画像は取得しません`);
    } else {
      fetchedLogoUrl = await tryDownloadOfficialImage(newBrand.website, logoRelPath, true, newBrand.id);
    }
    if (fetchedLogoUrl) {
      newBrand.logo = logoRelPath;
      newBrand.logoSourceUrl = fetchedLogoUrl;
    }

    const contentPath = getContentFilePath('brands', normalizedSlug);
    const existingMeta = enrichmentMeta.brands[normalizedSlug];
    const isDowngradeBlocked =
      !ALLOW_MODEL_DOWNGRADE &&
      Boolean(existingMeta && existingMeta.tier > CURRENT_MODEL_TIER) &&
      fs.existsSync(contentPath);

    const mergedBrand: Brand = existingBrand
      ? {
          ...existingBrand,
          ...newBrand,
          description: isDowngradeBlocked ? existingBrand.description : newBrand.description,
          logo: newBrand.logo || existingBrand.logo,
          logoSourceUrl: newBrand.logoSourceUrl || existingBrand.logoSourceUrl,
          referenceSources:
            newBrand.referenceSources && newBrand.referenceSources.length > 0
              ? newBrand.referenceSources
              : existingBrand.referenceSources,
        }
      : newBrand;

    if (idx >= 0) {
      brandsData.brands[idx] = mergedBrand;
    } else {
      brandsData.brands.push(mergedBrand);
    }

    if (isDowngradeBlocked && existingMeta) {
      console.log(
        `🛡️ [Downgrade Guard] Brand "${mergedBrand.id}" は上位モデル (${existingMeta.model}) で生成済みのため上書きスキップ。`
      );
    } else {
      parsed.pageContent = await polishVoiceFields(ai, `Brand:${mergedBrand.id}`, parsed.pageContent, ['lineupGuide', 'reputationSummary']);
      assertNoSecretTerms(`Brand:${mergedBrand.id}`, parsed.pageContent);
      writeContentJson('brands', mergedBrand.slug, normalizeBrandPageContent(parsed.pageContent));
      enrichmentMeta.brands[mergedBrand.id] = {
        model: GEMINI_MODEL,
        tier: CURRENT_MODEL_TIER,
        personaVersion: PERSONA_VERSION,
        updatedAt: new Date().toISOString(),
      };
    }

    return mergedBrand;
  })();

  inFlightBrands.set(lockKey, task);
  try {
    return await task;
  } finally {
    inFlightBrands.delete(lockKey);
  }
}

function chooseColors(incoming: Lure['colors'], existing: Lure['colors']): Lure['colors'] {
  const inc = (incoming || []).filter((c) => c?.name?.trim());
  const prev = existing || [];
  if (prev.length > inc.length) return prev;
  return inc.length > 0 ? inc : undefined;
}

function mergeVariations(
  incoming: LureVariation[],
  existing: LureVariation[] | undefined,
  brandName: string,
  lureName: string,
  fallbackOfficialUrl?: string
): LureVariation[] {
  const existingMap = new Map((existing || []).map((v) => [v.name.toLowerCase(), v]));

  const merged = incoming.map((v) => {
    const prev = existingMap.get(v.name.toLowerCase());
    const officialLink =
      sanitizeOfficialUrl(v.officialLink) ||
      sanitizeOfficialUrl(prev?.officialLink) ||
      fallbackOfficialUrl;
    const asin = v.asin?.trim() || prev?.asin || undefined;
    const rakutenItemCode = v.rakutenItemCode?.trim() || prev?.rakutenItemCode || undefined;
    const normalizedVarRelease =
      normalizeReleaseDate(v.releaseDate).releaseDate ||
      normalizeReleaseDate(prev?.releaseDate).releaseDate;

    const mergedBase: LureVariation = {
      name: v.name,
      lengthMm: v.lengthMm,
      weightG: v.weightG,
      ...(v.buoyancy ? { buoyancy: v.buoyancy } : prev?.buoyancy ? { buoyancy: prev.buoyancy } : {}),
      ...(v.depthRange ? { depthRange: v.depthRange } : prev?.depthRange ? { depthRange: prev.depthRange } : {}),
      ...(v.hookSize ? { hookSize: v.hookSize } : prev?.hookSize ? { hookSize: prev.hookSize } : {}),
      ...(v.ringSize ? { ringSize: v.ringSize } : prev?.ringSize ? { ringSize: prev.ringSize } : {}),
      ...(v.priceJpy ? { priceJpy: v.priceJpy } : prev?.priceJpy ? { priceJpy: prev.priceJpy } : {}),
      ...(normalizedVarRelease ? { releaseDate: normalizedVarRelease } : {}),
      ...(officialLink ? { officialLink } : {}),
      ...(v.amazonLink?.trim()
        ? { amazonLink: v.amazonLink.trim() }
        : prev?.amazonLink
        ? { amazonLink: prev.amazonLink }
        : {}),
      ...(v.rakutenLink?.trim()
        ? { rakutenLink: v.rakutenLink.trim() }
        : prev?.rakutenLink
        ? { rakutenLink: prev.rakutenLink }
        : {}),
      ...(asin ? { asin } : {}),
      ...(rakutenItemCode ? { rakutenItemCode } : {}),
    };

    return {
      ...mergedBase,
      amazonLink: resolveAmazonUrl(mergedBase, brandName, lureName),
      rakutenLink: resolveRakutenUrl(mergedBase, brandName, lureName),
    };
  });

  // バリエーションの順序を安定させる（ウェイト昇順 > 全長昇順 > 名前昇順）
  return merged.sort((a: LureVariation, b: LureVariation) => {
    if (a.weightG !== b.weightG) return a.weightG - b.weightG;
    const lenA = a.lengthMm ?? 0;
    const lenB = b.lengthMm ?? 0;
    if (lenA !== lenB) return lenA - lenB;
    return a.name.localeCompare(b.name, 'ja', { numeric: true });
  });
}

async function enrichLure(
  ai: GoogleGenAI,
  lureQuery: string,
  brandsData: { brands: Brand[] },
  luresData: { lures: Lure[] },
  enrichmentMeta: EnrichmentMetaStore
): Promise<Lure> {
  console.log(`[Lure] Processing: ${lureQuery}`);

  const existingBrandsSummary = brandsData.brands.map((b) => `${b.id}:${b.name}`).join(', ');

  const writingStyle = [
    EDITORIAL_PERSONA_GUIDE,
    '',
    '【語り口（書き手の文体を多めに）】',
    '- ページ全体を、書き手の語り口（一人称「私」、です・ます、正直で少し自虐、生活の場面で語る）で書くこと。AIの解説記事ではなく、本人がスペックと評判を調べてまとめたページに読めるようにする。',
    '- 事実（スペック・数値・素材・サイズ・メーカーの経歴）は、調べた内容のとおり事実ベースで正確に書く。口調は付けてよいが、数字や事実を盛らない。',
    '- データ・スペック・評判から推測できること（どんな人・どんな場面に向くか、おすすめのポイント、迷う人への助言、気をつけたい点）は遠慮せず言い切り、根拠を1つ添える。各項目で「私なら〜」「正直〜」「〜だと見ています」などの見立てを積極的に入れる。',
    '- 作り話はしない。「投げた」「使った」「釣れた」「買った」「〇年使い込んだ」とは書かない。釣行・釣果・川の名前も作らない。評判は「〜とよく言われます」「レビューでもよく挙がるのが〜」の形で書く。',
    secretTermsInstruction(),
      '- JSON の文字列には Markdown 記号（**、#、- など）を入れない。',
    '',
    '【エリアトラウトルアー詳細ページ向けの記事要件】',
    '- 管理釣り場（ポンド・ストリームエリア）での実戦目線で、泳ぎ・巻き速度ごとの変化・レンジの刻み方・ローテーションでの立ち位置（放流直後〜スレた時間帯）・ウエイト選び・カラーローテーション・注意点を1,800〜2,500文字程度でまとめること。',
    '- 多くの管理釣り場がシングルフック・バーブレスをルールにしている前提で、標準フック仕様と交換時の注意にも触れること（釣り場ごとのルール確認を促す）。',
    '- ミノーの場合は、トゥイッチ・ダート・ストップ&ゴーなど操作ごとの動きの違いと、ニジマスとイロモノ（ヤマメ・イワナ・ブラウン等）での使い分けに必ず触れること。targetFish のイロモノは、公式説明や評判で明確にイロモノ向けとされている場合のみ付けること。',
  ].join('\n');

  const constraints = [
    '制約:',
    `- 既存メーカーに該当する場合は必ず既存IDを brandId に使用すること: ${existingBrandsSummary}`,
    '- 既存にない新メーカーの場合のみ小文字ケバブケース (a-z0-9-) の brandId を設定すること。',
    '- id と slug は `brandId-lure-slug` 形式の小文字ケバブケース (a-z0-9-) に統一すること。',
    '- 発売日 (releaseDate: YYYY-MM-DD または YYYY-MM) と発売年 (releaseYear) が公式ニュース・製品ページ等で確認できる場合は正確に記載すること（不明な場合は推測せず省略）。',
    `- tags は任意（0〜3個）。なお「新作」タグは発売日から1年以内をフロントエンド側で自動付与するため出力しないこと。該当する強みが明確な場合のみ次の候補から付与すること: ${STATIC_LURE_TAGS.join(', ')}`,
    '- variations は最大12件まで。ウエイト・サイズ展開（例: スプーン 0.8g / 1.6g / 2.4g、クランク 30F / 30SS）の正確な weightG / lengthMm（公式記載がある場合のみ）/ buoyancy / depthRange / hookSize を記載すること。',
    '- colors はメーカー通常ラインナップの全色（釣具店オリジナル・限定色は除く）。公式に記載のある名称・コードをそのまま使うこと。',
    '- hookType / barbless は公式に明記がある場合のみ記載すること（推測しない）。',
    '- officialProductUrl はメーカー公式の短い正規URLのみ出力すること。',
  ].join('\n');

  const { data: parsed, referenceSources } = await generateGroundedStructuredData<LureGenerationResult>(ai, {
    contextLabel: `Lure:${lureQuery}`,
    singlePassPrompt: [
      `エリアトラウトルアー「${lureQuery}」について、メーカー公式スペック（発売日・発売年・自重g・全長mm・浮力F/SS/S/SP・素材・潜行深度・標準フック（シングル/ダブル/トレブル・バーブレスか）・定価・公式URL・カラーラインナップ）とエリアアングラーの評判をWeb検索で詳しく調査し、指定スキーマのJSONを生成してください。`,
      writingStyle,
      constraints,
    ].join('\n'),
    researchPrompt: [
      `エリアトラウトルアー「${lureQuery}」について、公式製品ページ正規URL、発売日・発売年、ウエイト・サイズ展開（モデル名・自重g・全長mm・浮力・潜行深度・標準フック・リングサイズ・定価）、ボディ素材、アクション特性、得意な泳層、カラーラインナップ、およびエリアアングラーの実釣評価（得意な活性・巻き速度・ローテーションでの使い分け・注意点）を詳しく調査してください。`,
    ].join('\n'),
    extractionPrompt: [
      `エリアトラウトルアー「${lureQuery}」の調査結果をもとに、指定スキーマのJSONを生成してください。`,
      writingStyle,
      constraints,
    ].join('\n'),
    schema: lureOutputSchema,
    maxOutputTokens: 6144,
  });

  // 対象カテゴリ外（スピナー等）は登録しない（ブランド登録より前に判定し、不要なメーカーを作らない）
  if (!Object.hasOwn(CATEGORY_LABELS, parsed.lure.category)) {
    throw new Error(`対象外のカテゴリ（category=${parsed.lure.category}）のため登録しません: ${lureQuery}`);
  }

  const normalizedBrandId = toKebabSlug(parsed.lure.brandId);
  const rawSlug = toKebabSlug(parsed.lure.slug || parsed.lure.id || lureQuery);
  const candidateSlug = rawSlug.startsWith(`${normalizedBrandId}-`)
    ? rawSlug
    : `${normalizedBrandId}-${rawSlug}`;
  // 名寄せ: 同一シリーズが既にあれば、その slug に統合する（新しいページを作らない）
  const sameSeries = findSameSeriesLure(
    { brandId: normalizedBrandId, name: parsed.lure.name, nameJa: parsed.lure.nameJa, slug: candidateSlug },
    luresData.lures,
    brandsData.brands
  );
  const mergedIntoSeries = sameSeries && sameSeries.slug !== candidateSlug ? sameSeries : undefined;
  if (mergedIntoSeries) {
    console.log(`[Identity] "${lureQuery}" (${candidateSlug}) は既存の ${mergedIntoSeries.slug} と同一シリーズとして更新します`);
  }
  const normalizedSlug = sameSeries ? sameSeries.slug : candidateSlug;

  let matchedBrand = brandsData.brands.find((b) => b.id === normalizedBrandId);
  if (!matchedBrand) {
    console.log(`[Brand Auto-Sync] Brand "${normalizedBrandId}" not found in brands.json. Enriching brand...`);
    matchedBrand = await enrichBrand(
      ai,
      normalizedBrandId.replace(/-/g, ' '),
      brandsData,
      enrichmentMeta,
      normalizedBrandId
    );
  }

  const existingIdx = luresData.lures.findIndex((l) => l.id === normalizedSlug || l.slug === normalizedSlug);
  const existingLure = existingIdx >= 0 ? luresData.lures[existingIdx] : undefined;

  const officialProductUrl =
    (await resolveOfficialUrl(parsed.lure.officialProductUrl)) ||
    (await resolveOfficialUrl(existingLure?.officialProductUrl));

  const variations = mergeVariations(
    parsed.lure.variations,
    existingLure?.variations,
    matchedBrand.name,
    parsed.lure.nameJa || parsed.lure.name,
    officialProductUrl
  );

  const allowedTagSet = new Set<string>(STATIC_LURE_TAGS);
  const sanitizedParsedTags = Array.from(new Set((parsed.lure.tags || []).filter((t) => allowedTagSet.has(t))));
  const sanitizedExistingTags = Array.from(new Set((existingLure?.tags || []).filter((t) => allowedTagSet.has(t))));
  const resolvedTags = sanitizedParsedTags.length > 0 ? sanitizedParsedTags : sanitizedExistingTags;

  const parsedRelease = normalizeReleaseDate(parsed.lure.releaseDate);
  const existingRelease = normalizeReleaseDate(existingLure?.releaseDate);
  const resolvedReleaseDate = parsedRelease.releaseDate || existingRelease.releaseDate;
  const rawParsedYear =
    typeof parsed.lure.releaseYear === 'number' &&
    Number.isInteger(parsed.lure.releaseYear) &&
    parsed.lure.releaseYear >= 1950 &&
    parsed.lure.releaseYear <= 2100
      ? parsed.lure.releaseYear
      : undefined;
  const resolvedReleaseYear =
    parsedRelease.releaseYear || rawParsedYear || existingRelease.releaseYear || existingLure?.releaseYear;

  const parsedLureRest: Partial<Lure> & typeof parsed.lure = { ...parsed.lure };
  delete parsedLureRest.tags;
  delete parsedLureRest.releaseDate;
  delete parsedLureRest.releaseYear;
  const newLure: Lure = {
    ...parsedLureRest,
    id: normalizedSlug,
    slug: normalizedSlug,
    brandId: matchedBrand.id,
    // 名寄せで既存シリーズに統合した場合は、既存のシリーズ名を保つ（"Rigge 70" などのサイズ付きの名前で上書きしない）
    ...(mergedIntoSeries
      ? { name: mergedIntoSeries.name, ...(mergedIntoSeries.nameJa ? { nameJa: mergedIntoSeries.nameJa } : {}) }
      : {}),
    ...(resolvedReleaseDate ? { releaseDate: resolvedReleaseDate } : {}),
    ...(resolvedReleaseYear ? { releaseYear: resolvedReleaseYear } : {}),
    ...(officialProductUrl ? { officialProductUrl } : {}),
    ...(sanitizedParsedTags.length > 0 ? { tags: sanitizedParsedTags } : {}),
    // カラーは「メーカー標準色の全色」を持つ。手で確認した既存リストより AI の結果が短い場合は既存を残す
    ...(chooseColors(parsed.lure.colors, existingLure?.colors)
      ? { colors: chooseColors(parsed.lure.colors, existingLure?.colors) }
      : {}),
    variations,
    lastUpdatedAt: new Date().toISOString(),
    ...(referenceSources.length > 0 ? { referenceSources } : {}),
  };

  const imgRelPath = `/images/lures/${newLure.id}.jpg`;
  let fetchedImgUrl: string | undefined;
  if (!isImagePermissionGranted(matchedBrand.id)) {
    console.log(`  [Image] ${matchedBrand.id} (${newLure.name}): メーカーの掲載許可がないため製品画像は取得しません`);
  } else {
    fetchedImgUrl = await tryDownloadOfficialImage(newLure.officialProductUrl, imgRelPath, false, matchedBrand.id);
  }
  if (fetchedImgUrl) {
    newLure.image = imgRelPath;
    newLure.imageSourceUrl = fetchedImgUrl;
  }

  const contentPath = getContentFilePath('lures', normalizedSlug);
  const existingMeta = enrichmentMeta.lures[normalizedSlug];
  const isDowngradeBlocked =
    !ALLOW_MODEL_DOWNGRADE &&
    Boolean(existingMeta && existingMeta.tier > CURRENT_MODEL_TIER) &&
    fs.existsSync(contentPath);

  const mergedLure: Lure = existingLure
    ? {
        ...existingLure,
        ...newLure,
        image: newLure.image || existingLure.image,
        imageSourceUrl: newLure.imageSourceUrl || existingLure.imageSourceUrl,
        officialProductUrl: newLure.officialProductUrl || existingLure.officialProductUrl,
        ...(resolvedReleaseDate ? { releaseDate: resolvedReleaseDate } : {}),
        ...(resolvedReleaseYear ? { releaseYear: resolvedReleaseYear } : {}),
        ...(resolvedTags.length > 0 ? { tags: resolvedTags } : { tags: undefined }),
        referenceSources:
          newLure.referenceSources && newLure.referenceSources.length > 0
            ? newLure.referenceSources
            : existingLure.referenceSources,
      }
    : newLure;

  if (!mergedLure.tags || mergedLure.tags.length === 0) {
    delete mergedLure.tags;
  }

  if (existingIdx >= 0) {
    luresData.lures[existingIdx] = mergedLure;
  } else {
    luresData.lures.push(mergedLure);
  }

  if (isDowngradeBlocked && existingMeta) {
    console.log(
      `🛡️ [Downgrade Guard] Lure "${mergedLure.slug}" は上位モデル (${existingMeta.model}) で生成済みのため上書きスキップ。`
    );
  } else {
    parsed.pageContent = await polishVoiceFields(ai, `Lure:${mergedLure.slug}`, parsed.pageContent, [
      'recommendedFor',
      'cautions',
      'suitableFields',
    ]);
    assertNoSecretTerms(`Lure:${mergedLure.slug}`, parsed.pageContent);
    writeContentJson('lures', mergedLure.slug, normalizeLurePageContent(parsed.pageContent));
    enrichmentMeta.lures[mergedLure.slug] = {
      model: GEMINI_MODEL,
      tier: CURRENT_MODEL_TIER,
      personaVersion: PERSONA_VERSION,
      updatedAt: new Date().toISOString(),
    };
  }

  return mergedLure;
}

// --- 6.5 項目指定モード（--fields）: 空のスペックだけを、公式ページで確かめられた値で埋める ---

export const ENRICHABLE_FIELDS = ['releaseYear', 'hookType', 'barbless', 'referencePriceJpy', 'colors'] as const;
export type EnrichableField = (typeof ENRICHABLE_FIELDS)[number];

/** `--fields releaseYear,hookType` / `--fields=...` / 環境変数 ENRICH_FIELDS から調べる項目を読む。指定が無ければ null */
export function parseEnrichFields(argv: readonly string[], envValue?: string): EnrichableField[] | null {
  let raw: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--fields') raw = argv[i + 1];
    else if (arg.startsWith('--fields=')) raw = arg.slice('--fields='.length);
  }
  raw = raw ?? envValue;
  if (raw === undefined || raw.trim() === '') return null;

  const requested = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = requested.filter((f) => !(ENRICHABLE_FIELDS as readonly string[]).includes(f));
  if (unknown.length > 0) {
    throw new Error(`--fields に未対応の項目があります: ${unknown.join(', ')}（指定できる項目: ${ENRICHABLE_FIELDS.join(', ')}）`);
  }
  return Array.from(new Set(requested)) as EnrichableField[];
}

/** その項目がまだ空か */
export function isFieldMissing(lure: Lure, field: EnrichableField): boolean {
  switch (field) {
    case 'releaseYear':
      return !lure.releaseYear && !lure.releaseDate;
    case 'hookType':
      return !lure.hookType;
    case 'barbless':
      return typeof lure.barbless !== 'boolean';
    case 'referencePriceJpy':
      return !(typeof lure.referencePriceJpy === 'number' && lure.referencePriceJpy > 0);
    case 'colors':
      return !lure.colors || lure.colors.length === 0;
  }
}

export function missingFieldsOf(lure: Lure, fields: readonly EnrichableField[]): EnrichableField[] {
  return fields.filter((f) => isFieldMissing(lure, f));
}

/** 1 項目ぶんの調査結果。sourceUrl は値を確かめた公式ページ */
interface FieldFinding<T> {
  value?: T;
  sourceUrl?: string;
  sourceTitle?: string;
}

export interface FieldFindings {
  releaseYear?: FieldFinding<number> & { releaseDate?: string };
  hookType?: FieldFinding<string>;
  barbless?: FieldFinding<boolean>;
  referencePriceJpy?: FieldFinding<number>;
  colors?: FieldFinding<{ name: string; code?: string; colorType: string }[]>;
}

export interface FieldReportRow {
  slug: string;
  lureName: string;
  field: EnrichableField;
  value: string;
  sourceUrl: string;
}

export interface FieldRejection {
  slug: string;
  field: EnrichableField;
  reason: string;
}

const hostOf = (url: string | undefined): string | undefined => {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return undefined;
  }
};

const sameSite = (a: string, b: string): boolean => a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);

/** メーカー公式サイト（brands.json の website と、ルアーの公式製品ページ）のホスト */
export function officialHostsOf(lure: Lure, brand: Brand): string[] {
  return [hostOf(brand.website), hostOf(lure.officialProductUrl)].filter((h): h is string => Boolean(h));
}

/**
 * 出典として使ってよい URL か。
 * - メーカー公式サイトのページであること
 * - そのサイトを今回の Web 検索で実際に参照していること（モデルが URL を作っただけのものは使わない）
 */
export function isAcceptableSource(
  sourceUrl: string | undefined,
  officialHosts: readonly string[],
  groundedSources: readonly ReferenceSource[]
): boolean {
  const host = hostOf(sourceUrl);
  if (!sourceUrl || !host || !sourceUrl.startsWith('http') || isGroundingRedirectUrl(sourceUrl)) return false;
  if (!officialHosts.some((h) => sameSite(host, h))) return false;
  const groundedHosts = groundedSources.map((r) => hostOf(r.url)).filter((h): h is string => Boolean(h));
  return groundedHosts.some((h) => sameSite(host, h));
}

const isValidYear = (y: unknown): y is number => typeof y === 'number' && Number.isInteger(y) && y >= 1950 && y <= 2100;

/**
 * 調査結果を、空の項目にだけ書き込む純粋関数。
 * 出典が公式ページで確かめられないもの・値の形が不正なもの・すでに値がある項目は書き込まない。
 * 書き込んだ値の出典は referenceSources に足す。
 */
export function applyFieldFindings(
  lure: Lure,
  brand: Brand,
  fields: readonly EnrichableField[],
  findings: FieldFindings,
  groundedSources: readonly ReferenceSource[]
): { lure: Lure; rows: FieldReportRow[]; rejections: FieldRejection[] } {
  const next: Lure = { ...lure };
  const rows: FieldReportRow[] = [];
  const rejections: FieldRejection[] = [];
  const addedSources: ReferenceSource[] = [];
  const officialHosts = officialHostsOf(lure, brand);
  const lureName = lure.nameJa || lure.name;

  const reject = (field: EnrichableField, reason: string) => rejections.push({ slug: lure.slug, field, reason });
  const accept = (field: EnrichableField, value: string, finding: FieldFinding<unknown>) => {
    const url = finding.sourceUrl!.trim();
    rows.push({ slug: lure.slug, lureName, field, value, sourceUrl: url });
    addedSources.push({ title: finding.sourceTitle?.trim() || `${brand.name} 公式: ${lureName}`, url });
  };

  for (const field of fields) {
    if (!isFieldMissing(lure, field)) continue;
    const finding = findings[field] as FieldFinding<unknown> | undefined;
    if (!finding || finding.value === undefined || finding.value === null) {
      reject(field, '公式ページで確認できず');
      continue;
    }
    if (!isAcceptableSource(finding.sourceUrl?.trim(), officialHosts, groundedSources)) {
      reject(field, `出典が公式ページとして確認できない（${finding.sourceUrl || '出典なし'}）`);
      continue;
    }

    switch (field) {
      case 'releaseYear': {
        const f = findings.releaseYear!;
        const normalized = normalizeReleaseDate(f.releaseDate);
        const year = normalized.releaseYear ?? f.value;
        if (!isValidYear(year) || (isValidYear(f.value) && normalized.releaseYear && normalized.releaseYear !== f.value)) {
          reject(field, `発売年が不正（${f.value} / ${f.releaseDate ?? '-'}）`);
          break;
        }
        next.releaseYear = year;
        if (normalized.releaseDate) next.releaseDate = normalized.releaseDate;
        accept(field, normalized.releaseDate ?? String(year), f);
        break;
      }
      case 'hookType': {
        const v = findings.hookType!.value!;
        if (!Object.hasOwn(HOOK_TYPE_LABELS, v)) {
          reject(field, `フック種別が不正（${v}）`);
          break;
        }
        next.hookType = v as Lure['hookType'];
        accept(field, HOOK_TYPE_LABELS[v as keyof typeof HOOK_TYPE_LABELS], findings.hookType!);
        break;
      }
      case 'barbless': {
        const v = findings.barbless!.value;
        if (typeof v !== 'boolean') {
          reject(field, `バーブレスの値が不正（${String(v)}）`);
          break;
        }
        next.barbless = v;
        accept(field, v ? 'バーブレス' : 'バーブ付き', findings.barbless!);
        break;
      }
      case 'referencePriceJpy': {
        const v = findings.referencePriceJpy!.value;
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 100 || v > 50000) {
          reject(field, `参考価格が不正（${String(v)}）`);
          break;
        }
        next.referencePriceJpy = Math.round(v);
        accept(field, `${Math.round(v).toLocaleString('ja-JP')}円`, findings.referencePriceJpy!);
        break;
      }
      case 'colors': {
        const raw = Array.isArray(findings.colors!.value) ? findings.colors!.value : [];
        const colors = raw
          .filter((c) => c && typeof c.name === 'string' && c.name.trim() && Object.hasOwn(COLOR_TYPE_LABELS, c.colorType))
          .map((c) => ({
            name: c.name.trim(),
            ...(c.code?.trim() ? { code: c.code.trim() } : {}),
            colorType: c.colorType as NonNullable<Lure['colors']>[number]['colorType'],
          }));
        if (colors.length === 0) {
          reject(field, 'カラーが空、または種類が不正');
          break;
        }
        next.colors = colors;
        accept(field, `${colors.length}色`, findings.colors!);
        break;
      }
    }
  }

  if (addedSources.length > 0) {
    const merged = [...(lure.referenceSources || [])];
    for (const src of addedSources) {
      if (!merged.some((r) => r.url === src.url)) merged.push(src);
    }
    next.referenceSources = merged;
    next.lastUpdatedAt = new Date().toISOString();
  }

  return { lure: next, rows, rejections };
}

const FIELD_LABELS: Record<EnrichableField, string> = {
  releaseYear: '発売年',
  hookType: 'フック種別',
  barbless: 'バーブレス',
  referencePriceJpy: '参考価格',
  colors: 'カラー',
};

/** PR 本文に貼る「ルアー・項目・値・出典」の表 */
export function formatFieldReport(rows: readonly FieldReportRow[]): string {
  if (rows.length === 0) return '書き込んだ値はありません。';
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  return [
    '| ルアー | 項目 | 値 | 出典 |',
    '|---|---|---|---|',
    ...rows.map((r) => `| ${esc(r.lureName)}（\`${r.slug}\`） | ${FIELD_LABELS[r.field]} | ${esc(r.value)} | ${esc(r.sourceUrl)} |`),
  ].join('\n');
}

const findingSchema = (value: Schema, extra: Record<string, Schema> = {}): Schema => ({
  type: Type.OBJECT,
  properties: {
    value,
    ...extra,
    sourceUrl: { type: Type.STRING, description: '値を確認したメーカー公式ページの URL（公式で確認できない場合は項目ごと省略）' },
    sourceTitle: { type: Type.STRING, description: '出典ページのタイトル' },
  },
  required: ['value', 'sourceUrl'],
});

const FIELD_SCHEMAS: Record<EnrichableField, Schema> = {
  releaseYear: findingSchema(
    { type: Type.NUMBER, description: '発売年（YYYY）' },
    { releaseDate: { type: Type.STRING, description: '発売日（YYYY-MM-DD または YYYY-MM。不明なら省略）' } }
  ),
  hookType: findingSchema({ type: Type.STRING, enum: enumOf(HOOK_TYPE_LABELS), description: '標準装備フックの種類' }),
  barbless: findingSchema({ type: Type.BOOLEAN, description: '標準フックがバーブレスなら true、バーブ付きと明記されていれば false' }),
  referencePriceJpy: findingSchema({ type: Type.NUMBER, description: '代表モデルのメーカー希望小売価格（税込・円）' }),
  colors: findingSchema({
    type: Type.ARRAY,
    description: 'メーカー通常ラインナップの全色（限定色・釣具店オリジナルは除く）',
    items: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        code: { type: Type.STRING },
        colorType: { type: Type.STRING, enum: enumOf(COLOR_TYPE_LABELS) },
      },
      required: ['name', 'colorType'],
    },
  }),
};

function buildFieldsSchema(fields: readonly EnrichableField[]): Schema {
  return {
    type: Type.OBJECT,
    properties: Object.fromEntries(fields.map((f) => [f, FIELD_SCHEMAS[f]])),
  };
}

async function enrichLureFields(
  ai: GoogleGenAI,
  lure: Lure,
  brand: Brand,
  fields: readonly EnrichableField[]
): Promise<{ lure: Lure; rows: FieldReportRow[]; rejections: FieldRejection[] }> {
  const lureName = `${brand.name} ${lure.name}${lure.nameJa && lure.nameJa !== lure.name ? `（${lure.nameJa}）` : ''}`;
  const officialHint = [lure.officialProductUrl, brand.website].filter(Boolean).join(' / ');
  const fieldList = fields.map((f) => FIELD_LABELS[f]).join('・');
  const rules = [
    '制約:',
    `- メーカー公式サイト（${officialHint || 'メーカー公式'}）のページで確認できた値だけを出力すること。釣具店・ブログ・SNS・通販サイトの情報は使わない。`,
    '- 確認できない項目は推測せず、その項目ごと省略すること。',
    '- sourceUrl には値を確認した公式ページの正規 URL を書くこと。',
  ].join('\n');

  const { data, referenceSources } = await generateGroundedStructuredData<FieldFindings>(ai, {
    contextLabel: `Fields:${lure.slug}`,
    singlePassPrompt: [
      `エリアトラウトルアー「${lureName}」の次の項目を、メーカー公式ページで調べて指定スキーマの JSON を生成してください: ${fieldList}`,
      rules,
    ].join('\n'),
    researchPrompt: `エリアトラウトルアー「${lureName}」のメーカー公式ページを探し、${fieldList}の公式記載と、そのページの URL を調べてください。`,
    extractionPrompt: [`エリアトラウトルアー「${lureName}」の調査結果から、指定スキーマの JSON を生成してください。`, rules].join('\n'),
    schema: buildFieldsSchema(fields),
    maxOutputTokens: fields.includes('colors') ? 3072 : 1024,
  });

  // モデルが返した出典がリダイレクト URL のときは、実際のページに解決してから判定する
  for (const field of fields) {
    const finding = data[field] as FieldFinding<unknown> | undefined;
    if (finding?.sourceUrl) finding.sourceUrl = await resolveOfficialUrl(finding.sourceUrl);
  }

  return applyFieldFindings(lure, brand, fields, data, referenceSources);
}

/** 項目指定モードの対象: TARGET_LURES があればそのルアー、無ければ指定項目のどれかが空のルアー（古い順） */
export function selectFieldTargets(
  lures: readonly Lure[],
  brands: readonly Brand[],
  fields: readonly EnrichableField[],
  rawTargets: string,
  maxItems: number
): Lure[] {
  const queries = rawTargets.split(',').map((s) => s.trim()).filter(Boolean);
  const pool =
    queries.length > 0
      ? queries
          .map(
            (q) =>
              lures.find((l) => l.slug === q || l.id === q) ||
              findSameSeriesLureByQuery(q, [...lures], [...brands])
          )
          .filter((l): l is Lure => Boolean(l))
      : [...lures].sort((a, b) => parseTimestampMs(a.lastUpdatedAt) - parseTimestampMs(b.lastUpdatedAt));
  const unique = Array.from(new Map(pool.map((l) => [l.slug, l])).values());
  return unique.filter((l) => missingFieldsOf(l, fields).length > 0).slice(0, maxItems);
}

async function runFieldsMode(fields: EnrichableField[], dryRun: boolean): Promise<void> {
  const brandsData: { brands: Brand[] } = JSON.parse(fs.readFileSync(BRANDS_JSON, 'utf-8'));
  const luresData: { lures: Lure[] } = JSON.parse(fs.readFileSync(LURES_JSON, 'utf-8'));
  const rawLures = (process.env.TARGET_LURES || process.env.TARGET_PRODUCTS || '').trim();
  const targets = selectFieldTargets(luresData.lures, brandsData.brands, fields, rawLures, resolveMaxItems(10));

  console.log(`[mode=fields] 項目: ${fields.join(', ')} / 対象: ${targets.length}件`);
  for (const l of targets) console.log(`  - ${l.slug}: ${missingFieldsOf(l, fields).join(', ')}`);

  if (targets.length === 0) {
    console.log('ℹ️ 指定項目が空のルアーはありませんでした。');
    return;
  }
  if (dryRun) {
    console.log('ℹ️ DRY_RUN=true のため、対象の表示のみで終了します（Gemini API は呼びません）。');
    return;
  }

  const ai = createGenAiClient();
  const rows: FieldReportRow[] = [];
  const rejections: FieldRejection[] = [];
  const failed: { slug: string; error: string }[] = [];

  const CHUNK_SIZE = 3;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    await Promise.all(
      targets.slice(i, i + CHUNK_SIZE).map(async (target) => {
        const brand = brandsData.brands.find((b) => b.id === target.brandId);
        if (!brand) {
          failed.push({ slug: target.slug, error: `メーカー ${target.brandId} が見つからない` });
          return;
        }
        try {
          const result = await enrichLureFields(ai, target, brand, missingFieldsOf(target, fields));
          rows.push(...result.rows);
          rejections.push(...result.rejections);
          const idx = luresData.lures.findIndex((l) => l.slug === target.slug);
          if (result.rows.length > 0 && idx >= 0) luresData.lures[idx] = result.lure;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(`❌ [Fields Failed] ${target.slug}: ${message}`);
          failed.push({ slug: target.slug, error: message });
        }
      })
    );
  }

  rows.sort((a, b) => a.slug.localeCompare(b.slug) || ENRICHABLE_FIELDS.indexOf(a.field) - ENRICHABLE_FIELDS.indexOf(b.field));
  if (rows.length > 0) {
    fs.writeFileSync(LURES_JSON, `${JSON.stringify(luresData, null, 2)}\n`, 'utf-8');
    regenerateDocs(brandsData.brands, luresData.lures);
  }

  const report = [
    `## 項目指定モードの結果（${fields.join(', ')}）`,
    '',
    formatFieldReport(rows),
    ...(rejections.length > 0
      ? ['', '### 書き込まなかった項目', '', ...rejections.map((r) => `- \`${r.slug}\` ${FIELD_LABELS[r.field]}: ${r.reason}`)]
      : []),
    ...(failed.length > 0 ? ['', '### 失敗', '', ...failed.map((f) => `- \`${f.slug}\`: ${f.error}`)] : []),
  ].join('\n');
  console.log(`\n${report}\n`);
  // GitHub Actions ではジョブのサマリーにも出す（PR 本文に貼れるように）
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);

  logUsageSummary();
  if (rows.length === 0 && failed.length === targets.length) {
    throw new Error(`全件 (${failed.length}件) の処理に失敗しました。`);
  }
}

function createGenAiClient(): GoogleGenAI {
  if (USE_VERTEXAI) {
    return createVertexGemini({ project: GCP_PROJECT_ID, location: GCP_LOCATION });
  }
  // APIキー指定なしで初期化（環境変数等による暗黙の認証を期待）
  return new GoogleGenAI();
}

// --- 7. ドキュメント再生成 ---


// --- 8. モード判定・上限計算・鮮度フィルタ ---

function resolveBatchMode(): BatchMode {
  const rawMode = (process.env.BATCH_MODE || '').trim().toLowerCase();
  if (rawMode === 'specify' || rawMode === 'discover' || rawMode === 'refresh_incomplete' || rawMode === 'refresh_existing') {
    return rawMode;
  }
  if (process.env.DISCOVER_NEW === 'true') {
    return 'discover';
  }
  return 'specify';
}

function resolveRefreshScope(): RefreshScope {
  const raw = (process.env.REFRESH_SCOPE || 'lures').trim().toLowerCase();
  if (raw === 'brands' || raw === 'both' || raw === 'lures') return raw;
  if (raw === 'products') return 'lures';
  return 'lures';
}

function resolveMaxItems(defaultValue: number): number {
  const raw = process.env.MAX_ITEMS || process.env.DISCOVER_LIMIT || String(defaultValue);
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultValue;
  return Math.min(parsed, HARD_MAX_ITEMS);
}

function resolveStaleDays(defaultValue: number): number {
  const raw = process.env.STALE_DAYS;
  if (raw === undefined || raw.trim() === '') return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return defaultValue;
  return parsed;
}

function parseTimestampMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

function filterAndSortByStaleness<T extends { lastUpdatedAt?: string }>(
  items: T[],
  staleDays: number
): { eligible: T[]; skippedFreshCount: number } {
  const nowMs = Date.now();
  const thresholdMs = staleDays * 24 * 60 * 60 * 1000;
  const eligible: T[] = [];
  let skippedFreshCount = 0;

  for (const item of items) {
    const updatedMs = parseTimestampMs(item.lastUpdatedAt);
    if (staleDays > 0 && updatedMs > 0 && nowMs - updatedMs < thresholdMs) {
      skippedFreshCount += 1;
      continue;
    }
    eligible.push(item);
  }

  eligible.sort((a, b) => parseTimestampMs(a.lastUpdatedAt) - parseTimestampMs(b.lastUpdatedAt));
  return { eligible, skippedFreshCount };
}

// --- 9. メイン実行処理 ---

async function main() {
  const dryRun = process.env.DRY_RUN === 'true';
  const fields = parseEnrichFields(process.argv.slice(2), process.env.ENRICH_FIELDS);
  if (fields) {
    await runFieldsMode(fields, dryRun);
    return;
  }

  const mode = resolveBatchMode();
  const rawBrands = (process.env.TARGET_BRANDS || '').trim();
  const rawLures = (process.env.TARGET_LURES || process.env.TARGET_PRODUCTS || '').trim();

  const brandsData: { brands: Brand[] } = JSON.parse(fs.readFileSync(BRANDS_JSON, 'utf-8'));
  const luresData: { lures: Lure[] } = JSON.parse(fs.readFileSync(LURES_JSON, 'utf-8'));
  const enrichmentMeta = loadEnrichmentMeta();

  console.log(
    USE_VERTEXAI
      ? `[Config] mode=${mode}, backend=vertexai, project=${GCP_PROJECT_ID || '(unset)'}, location=${GCP_LOCATION}, model=${GEMINI_MODEL} (tier=${CURRENT_MODEL_TIER}), persona=${PERSONA_VERSION}`
      : `[Config] mode=${mode}, backend=google-ai-studio, model=${GEMINI_MODEL} (tier=${CURRENT_MODEL_TIER}), persona=${PERSONA_VERSION}`
  );

  let targetBrands: string[] = [];
  let targetLures: string[] = [];

  if (mode === 'specify') {
    const maxItems = resolveMaxItems(10);
    targetBrands = rawBrands.split(',').map((s) => s.trim()).filter(Boolean);
    targetLures = rawLures.split(',').map((s) => s.trim()).filter(Boolean);

    if (targetBrands.length === 0 && targetLures.length === 0) {
      console.log(
        'ℹ️ [mode=specify] TARGET_BRANDS と TARGET_LURES が空のため、安全のため処理をスキップしました。'
      );
      return;
    }

    const total = targetBrands.length + targetLures.length;
    if (total > maxItems) {
      console.warn(`⚠️ 指定件数 (${total}) が上限 MAX_ITEMS (${maxItems}) を超えたため、先頭から上限件数のみ処理します。`);
      targetBrands = targetBrands.slice(0, maxItems);
      targetLures = targetLures.slice(0, Math.max(0, maxItems - targetBrands.length));
    }
  } else if (mode === 'refresh_incomplete' || mode === 'refresh_existing') {
    const scope = resolveRefreshScope();
    const maxItems = resolveMaxItems(5);
    const staleDays = resolveStaleDays(30);
    const brandNameMap = new Map(brandsData.brands.map((b) => [b.id, b.name]));

    const baseCandidateBrands =
      mode === 'refresh_incomplete'
        ? brandsData.brands.filter(
            (b) => !b.referenceSources?.length || !b.logo || !fs.existsSync(getContentFilePath('brands', b.slug))
          )
        : brandsData.brands;

    const baseCandidateLures =
      mode === 'refresh_incomplete'
        ? luresData.lures.filter(
            (l) =>
              !l.referenceSources?.length ||
              !l.officialProductUrl ||
              !l.image ||
              !fs.existsSync(getContentFilePath('lures', l.slug))
          )
        : luresData.lures;

    let skippedHigherTierBrands = 0;
    const rawCandidateBrands = ALLOW_MODEL_DOWNGRADE
      ? baseCandidateBrands
      : baseCandidateBrands.filter((b) => {
          const metaTier = enrichmentMeta.brands[b.id]?.tier ?? 0;
          if (metaTier > CURRENT_MODEL_TIER) {
            skippedHigherTierBrands += 1;
            return false;
          }
          return true;
        });

    let skippedHigherTierLures = 0;
    const rawCandidateLures = ALLOW_MODEL_DOWNGRADE
      ? baseCandidateLures
      : baseCandidateLures.filter((l) => {
          const metaTier = enrichmentMeta.lures[l.slug]?.tier ?? 0;
          if (metaTier > CURRENT_MODEL_TIER) {
            skippedHigherTierLures += 1;
            return false;
          }
          return true;
        });

    const { eligible: candidateBrands, skippedFreshCount: skippedBrands } = filterAndSortByStaleness(
      rawCandidateBrands,
      staleDays
    );
    const { eligible: candidateLures, skippedFreshCount: skippedLures } = filterAndSortByStaleness(
      rawCandidateLures,
      staleDays
    );

    const formatLureQuery = (l: Lure): string => {
      const brandName = (brandNameMap.get(l.brandId) || l.brandId).trim();
      const lureName = l.name.trim();
      return lureName.toLowerCase().startsWith(brandName.toLowerCase()) ? lureName : `${brandName} ${lureName}`;
    };

    if (scope === 'brands') {
      targetBrands = candidateBrands.slice(0, maxItems).map((b) => b.name);
    } else if (scope === 'lures') {
      targetLures = candidateLures.slice(0, maxItems).map(formatLureQuery);
    } else {
      const brandQuota = Math.min(candidateBrands.length, Math.ceil(maxItems / 2));
      const lureQuota = Math.max(0, maxItems - brandQuota);
      targetBrands = candidateBrands.slice(0, brandQuota).map((b) => b.name);
      targetLures = candidateLures.slice(0, lureQuota).map(formatLureQuery);
    }

    const tierSkipSummary =
      skippedHigherTierBrands > 0 || skippedHigherTierLures > 0
        ? ` / 上位モデル保護スキップ: brands=${skippedHigherTierBrands}件, lures=${skippedHigherTierLures}件`
        : '';

    if (targetBrands.length === 0 && targetLures.length === 0) {
      console.log(
        `ℹ️ [mode=${mode}, scope=${scope}, staleDays=${staleDays}] 更新対象はありませんでした（直近${staleDays}日以内の更新済みスキップ: brands=${skippedBrands}件, lures=${skippedLures}件${tierSkipSummary}）。`
      );
      return;
    }

    console.log(
      `[mode=${mode}, scope=${scope}, staleDays=${staleDays}, maxItems=${maxItems}] 今回対象: brands=${targetBrands.length}件, lures=${targetLures.length}件`
    );
  }

  const ai = createGenAiClient();

  if (mode === 'discover') {
    const limit = resolveMaxItems(5);
    const discovered = await discoverNewLures(ai, brandsData, luresData, limit);
    // 未登録メーカーは先に登録しない（ルアーが 1 件もないメーカーページができるため）。
    // ルアーを登録するときに、そのメーカーが未登録なら enrichLure の Brand Auto-Sync で登録される。
    targetBrands = [];
    targetLures = discovered.newLures;

    console.log(
      `[Discovery] 未登録メーカー（参考・ルアー登録時に自動追加） (${discovered.missingBrands.length}件): ${discovered.missingBrands.join(', ') || '(なし)'}`
    );
    console.log(`[Discovery] 未登録エリアルアー (${targetLures.length}件): ${targetLures.join(', ') || '(なし)'}`);

    if (dryRun) {
      console.log('ℹ️ DRY_RUN=true のため、発見結果の表示のみで終了します（個別ページの生成なし）。');
      logUsageSummary();
      return;
    }

    if (targetLures.length === 0) {
      console.log('ℹ️ 新規に追加すべき未登録のエリアルアーはありませんでした。');
      logUsageSummary();
      return;
    }
  }

  const succeededBrands: string[] = [];
  const succeededLures: string[] = [];
  const failedItems: { type: 'brand' | 'lure'; name: string; error: string }[] = [];

  const CHUNK_SIZE = 3;
  for (let i = 0; i < targetBrands.length; i += CHUNK_SIZE) {
    const chunk = targetBrands.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (brandName) => {
        try {
          const brand = await enrichBrand(ai, brandName, brandsData, enrichmentMeta);
          succeededBrands.push(`${brand.name} (${brand.id})`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(`❌ [Brand Failed] ${brandName}: ${message}`);
          failedItems.push({ type: 'brand', name: brandName, error: message });
        }
      })
    );
  }

  for (let i = 0; i < targetLures.length; i += CHUNK_SIZE) {
    const chunk = targetLures.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (lureName) => {
        try {
          const lure = await enrichLure(ai, lureName, brandsData, luresData, enrichmentMeta);
          succeededLures.push(`${lure.brandId}/${lure.name} (${lure.slug})`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error(`❌ [Lure Failed] ${lureName}: ${message}`);
          failedItems.push({ type: 'lure', name: lureName, error: message });
        }
      })
    );
  }

  const totalSucceeded = succeededBrands.length + succeededLures.length;
  if (totalSucceeded > 0) {
    fs.writeFileSync(BRANDS_JSON, `${JSON.stringify(brandsData, null, 2)}\n`, 'utf-8');
    fs.writeFileSync(LURES_JSON, `${JSON.stringify(luresData, null, 2)}\n`, 'utf-8');
    saveEnrichmentMeta(enrichmentMeta);
    regenerateDocs(brandsData.brands, luresData.lures);
  }

  console.log('\n--- 実行結果サマリー ---');
  console.log(`✅ 成功メーカー (${succeededBrands.length}件): ${succeededBrands.join(', ') || '(なし)'}`);
  console.log(`✅ 成功ルアー (${succeededLures.length}件): ${succeededLures.join(', ') || '(なし)'}`);
  if (failedItems.length > 0) {
    console.warn(`⚠️ 失敗 (${failedItems.length}件):`);
    for (const f of failedItems) {
      console.warn(`  - [${f.type}] ${f.name}: ${f.error}`);
    }
  }

  logUsageSummary();

  if (totalSucceeded === 0 && failedItems.length > 0) {
    throw new Error(`全件 (${failedItems.length}件) の処理に失敗しました。`);
  }

  console.log(`✅ ${SITE_NAME} Batch completed!`);
}

// 直接実行されたときだけ動かす（テストから関数を import しても API を呼ばない）
if (process.argv[1]?.endsWith('batch_enrich_lures.ts')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
