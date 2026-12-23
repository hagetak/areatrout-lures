import { Lure } from './types';
import { getReleaseSortTimestamp } from './utils';

/**
 * 2つのルアーのバリエーションから得られる全長レンジが ±10mm 拡張の範囲で重なるかを判定する。
 */
export function isLengthRangeOverlapping(target: Lure, candidate: Lure, bufferMm = 10): boolean {
  const targetLengths = (target.variations || [])
    .map((v) => v.lengthMm)
    .filter((n): n is number => typeof n === 'number' && !Number.isNaN(n));
  const candidateLengths = (candidate.variations || [])
    .map((v) => v.lengthMm)
    .filter((n): n is number => typeof n === 'number' && !Number.isNaN(n));

  if (targetLengths.length === 0 || candidateLengths.length === 0) {
    return false;
  }

  const targetMin = Math.min(...targetLengths);
  const targetMax = Math.max(...targetLengths);
  const candMin = Math.min(...candidateLengths);
  const candMax = Math.max(...candidateLengths);

  return candMin <= targetMax + bufferMm && candMax >= targetMin - bufferMm;
}

/**
 * 2つのルアーの自重レンジが ±bufferG の範囲で重なるかを判定する。
 */
export function isWeightRangeOverlapping(target: Lure, candidate: Lure, bufferG = 0.5): boolean {
  const tw = (target.variations || []).map((v) => v.weightG).filter((n) => typeof n === 'number' && !Number.isNaN(n));
  const cw = (candidate.variations || []).map((v) => v.weightG).filter((n) => typeof n === 'number' && !Number.isNaN(n));
  if (tw.length === 0 || cw.length === 0) return false;
  return Math.min(...cw) <= Math.max(...tw) + bufferG && Math.max(...cw) >= Math.min(...tw) - bufferG;
}

/**
 * ターゲットルアーと候補ルアーの関連度スコアを計算する。
 */
export function calculateRelatedScore(target: Lure, candidate: Lure): number {
  if (target.slug === candidate.slug) {
    return 0;
  }

  let score = 0;

  // 同じカテゴリ（スプーン同士・クランク同士など） +4
  if (target.category === candidate.category) {
    score += 4;
  }

  // 同じ buoyancy +2
  if (target.buoyancy === candidate.buoyancy) {
    score += 2;
  }

  // 自重レンジが ±0.5g の範囲で重なる +2（スプーンは全長非公表が多いため自重でも比較する）
  if (isWeightRangeOverlapping(target, candidate, 0.5)) {
    score += 2;
  }

  // 全長レンジ（variations の lengthMm の最小〜最大）が ±10mm の範囲で重なる +2
  if (isLengthRangeOverlapping(target, candidate, 10)) {
    score += 2;
  }

  // targetFish の共通数 × 1
  const targetFishSet = new Set(target.targetFish || []);
  const candFishSet = new Set(candidate.targetFish || []);
  for (const fish of candFishSet) {
    if (targetFishSet.has(fish)) {
      score += 1;
    }
  }

  // 泳層（swimRange）の共通があれば +1
  if (target.swimRange && candidate.swimRange) {
    const targetScaleSet = new Set(target.swimRange);
    if (candidate.swimRange.some((scale) => targetScaleSet.has(scale))) {
      score += 1;
    }
  }

  // 別メーカー +1
  if (target.brandId !== candidate.brandId) {
    score += 1;
  }

  return score;
}

/**
 * ターゲットルアーに関連するルアーのリストを関連度順に取得する純粋関数。
 * - 自分自身（slug が同じもの）は除外する。
 * - スコア 0 のものは含めない。
 * - 同点は getReleaseSortTimestamp の降順、さらに同じなら slug の昇順。
 */
export function getRelatedLures(target: Lure, all: Lure[], limit = 6): Lure[] {
  const candidates = all.filter((lure) => lure.slug !== target.slug);

  const scored = candidates
    .map((lure) => ({
      lure,
      score: calculateRelatedScore(target, lure),
    }))
    .filter((item) => item.score > 0);

  scored.sort((a, b) => {
    // スコア降順
    const scoreDiff = b.score - a.score;
    if (scoreDiff !== 0) {
      return scoreDiff;
    }

    // 発売日降順（新しい順）
    const timeDiff = getReleaseSortTimestamp(b.lure) - getReleaseSortTimestamp(a.lure);
    if (timeDiff !== 0) {
      return timeDiff;
    }

    // slug 昇順（決定性担保）
    if (a.lure.slug < b.lure.slug) return -1;
    if (a.lure.slug > b.lure.slug) return 1;
    return 0;
  });

  return scored.slice(0, limit).map((item) => item.lure);
}
