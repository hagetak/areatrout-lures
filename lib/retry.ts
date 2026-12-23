/**
 * 混み合い・上限（429 / 503 など）で失敗した API 呼び出しを、間隔を空けて再試行する。
 * Vertex AI の Gemini は1分あたりのトークン数（TPM）に上限があり、短時間に呼び出しが集中すると 429 になる。
 *
 * 時間の予算（setRunBudget）を超えそうなら、再試行せずに諦める。
 * GitHub Actions の実行時間（無料枠）を使い切らないことと、時間切れでそれまでの成果を失わないことを優先する。
 */

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

/** 再試行してよいエラーか（上限・混み合い・一時的な障害）。送る量が大きすぎる（400）などは再試行しない */
export function isRetryable(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = e?.status ?? e?.code;
  if (typeof status === 'number' && RETRYABLE_STATUS.has(status)) return true;
  const text = `${(err as Error)?.name ?? ''} ${String(e?.message ?? '')}`;
  return /RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|rate limit|quota exhausted|ECONNRESET|ETIMEDOUT|TimeoutError|AbortError|aborted|timed out/i.test(text);
}

/** n 回目（1 から）の失敗の後に待つ秒数（15 → 30 → 60、ばらつき ±20%） */
export function retryDelaySec(n: number, random: () => number = Math.random): number {
  const base = Math.min(60, 15 * 2 ** (n - 1));
  return Math.round(base * (0.8 + random() * 0.4));
}

let deadline = Number.POSITIVE_INFINITY;

/** この実行の時間の予算（分）。これを超えそうな再試行・新しい作業はしない */
export function setRunBudget(minutes: number, now = Date.now()): void {
  deadline = now + minutes * 60_000;
}

/** 予算の残り（ミリ秒）。予算がなければ Infinity */
export function remainingMs(now = Date.now()): number {
  return deadline - now;
}

/**
 * 1回の呼び出しの上限時間（ミリ秒）。混み合っていると応答が数分返らないことがあるので、呼び出しごとに打ち切る。
 * 予算の残りが少なければ、それに合わせて短くする（最短 10 秒）
 */
export function callTimeoutMs(maxMs: number, now = Date.now()): number {
  return Math.max(10_000, Math.min(maxMs, remainingMs(now) - 15_000));
}

export class BudgetExceededError extends Error {
  constructor(label: string) {
    super(`${label}: 時間の予算を超えるため中断しました`);
    this.name = 'BudgetExceededError';
  }
}

export async function withRetry<T>(
  label: string,
  fn: () => Promise<T>,
  opts: { attempts?: number; sleep?: (ms: number) => Promise<void>; log?: (msg: string) => void; now?: () => number } = {}
): Promise<T> {
  const attempts = opts.attempts ?? 4;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = opts.log ?? ((m: string) => console.warn(m));
  const now = opts.now ?? Date.now;
  for (let i = 1; ; i++) {
    if (remainingMs(now()) <= 0) throw new BudgetExceededError(label);
    const started = now();
    try {
      const result = await fn();
      log(`  ${label}: ${((now() - started) / 1000).toFixed(1)} 秒`);
      return result;
    } catch (e) {
      if (!isRetryable(e) || i >= attempts) throw e;
      const wait = retryDelaySec(i);
      // 待った後に、もう1回呼べるだけの時間（30 秒）が残らないなら諦める
      if (remainingMs(now()) < wait * 1000 + 30_000) throw new BudgetExceededError(label);
      log(`  ${label}: ${((now() - started) / 1000).toFixed(1)} 秒で失敗（${String((e as Error)?.message ?? e).slice(0, 120)}）。${wait} 秒待って再試行します（${i}/${attempts - 1}）`);
      await sleep(wait * 1000);
    }
  }
}
