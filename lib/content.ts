import fs from 'fs';
import path from 'path';
import type { BrandFeature, BrandPageContent, FaqItem, LurePageContent } from './types';

const CONTENT_DIR = path.join(process.cwd(), 'data', 'content');
const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// --- 正規化（JSON は AI 生成のため、型が崩れていても描画が壊れないようにする） ---

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

const faqArray = (v: unknown): FaqItem[] =>
  Array.isArray(v)
    ? v
        .map((f) => ({ question: str(f?.question), answer: str(f?.answer) }))
        .filter((f) => f.question && f.answer)
    : [];

const featureArray = (v: unknown): BrandFeature[] =>
  Array.isArray(v)
    ? v.map((f) => ({ title: str(f?.title), detail: str(f?.detail) })).filter((f) => f.title && f.detail)
    : [];

const asRecord = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};

export function normalizeLurePageContent(raw: unknown): LurePageContent {
  const r = asRecord(raw);
  return {
    catchHeadline: str(r.catchHeadline),
    overviewParagraph: str(r.overviewParagraph),
    swimAndActionReview: str(r.swimAndActionReview),
    castAndFieldHandling: str(r.castAndFieldHandling),
    sizeAndColorGuide: str(r.sizeAndColorGuide),
    suitableFields: strArray(r.suitableFields),
    recommendedFor: strArray(r.recommendedFor),
    cautions: strArray(r.cautions),
    faqs: faqArray(r.faqs),
  };
}

export function normalizeBrandPageContent(raw: unknown): BrandPageContent {
  const r = asRecord(raw);
  return {
    overviewParagraph: str(r.overviewParagraph),
    features: featureArray(r.features),
    lineupGuide: str(r.lineupGuide),
    reputationSummary: str(r.reputationSummary),
    faqs: faqArray(r.faqs),
  };
}

/** 空行区切りのテキストを段落の配列にする */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

// --- 読み込み（ビルド時のみ実行される） ---

function readContentJson(section: 'lures' | 'brands', slug: string): unknown | null {
  if (!SAFE_SLUG.test(slug)) return null;
  const filePath = path.join(CONTENT_DIR, section, `${slug}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    throw new Error(`Failed to parse ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function getLurePageContent(slug: string): LurePageContent | null {
  const raw = readContentJson('lures', slug);
  return raw === null ? null : normalizeLurePageContent(raw);
}

export function getBrandPageContent(slug: string): BrandPageContent | null {
  const raw = readContentJson('brands', slug);
  return raw === null ? null : normalizeBrandPageContent(raw);
}

export function hasLurePageContent(slug: string): boolean {
  if (!SAFE_SLUG.test(slug)) return false;
  return fs.existsSync(path.join(CONTENT_DIR, 'lures', `${slug}.json`));
}

export function hasBrandPageContent(slug: string): boolean {
  if (!SAFE_SLUG.test(slug)) return false;
  return fs.existsSync(path.join(CONTENT_DIR, 'brands', `${slug}.json`));
}

export const hasLureContent = hasLurePageContent;
export const hasBrandContent = hasBrandPageContent;

export function getContentFilePath(section: 'lures' | 'brands', slug: string): string {
  return path.join(CONTENT_DIR, section, `${slug}.json`);
}
