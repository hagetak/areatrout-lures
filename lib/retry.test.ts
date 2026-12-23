import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { BudgetExceededError, callTimeoutMs, isRetryable, remainingMs, retryDelaySec, setRunBudget, withRetry } from './retry';

describe('retry', () => {
  test('isRetryable: quota / overload / transient errors only', () => {
    assert.equal(isRetryable({ status: 429, message: 'TPM quota exhausted' }), true);
    assert.equal(isRetryable({ status: 503 }), true);
    assert.equal(isRetryable(new Error('{"error":{"status":"RESOURCE_EXHAUSTED"}}')), true);
    assert.equal(isRetryable({ status: 400, message: 'invalid argument' }), false);
    assert.equal(isRetryable({ status: 403 }), false);
    assert.equal(isRetryable(undefined), false);
    assert.equal(isRetryable(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })), true, 'a call cut off by its own timeout');
  });

  test('retryDelaySec grows 15 → 30 → 60 and caps at 60 (with ±20% jitter)', () => {
    assert.deepEqual([1, 2, 3, 4].map((n) => retryDelaySec(n, () => 0.5)), [15, 30, 60, 60]);
    assert.equal(retryDelaySec(1, () => 0), 12);
    assert.equal(retryDelaySec(1, () => 1), 18);
  });

  test('withRetry retries retryable errors, then succeeds', async () => {
    let calls = 0;
    const waits: number[] = [];
    const result = await withRetry(
      'x',
      async () => {
        calls++;
        if (calls < 3) throw Object.assign(new Error('quota'), { status: 429 });
        return 'ok';
      },
      { sleep: async (ms) => void waits.push(ms), log: () => {} }
    );
    assert.equal(result, 'ok');
    assert.equal(calls, 3);
    assert.equal(waits.length, 2);
  });

  test('withRetry gives up on non-retryable errors and after the last attempt', async () => {
    let calls = 0;
    await assert.rejects(withRetry('x', async () => { calls++; throw Object.assign(new Error('bad'), { status: 400 }); }, { sleep: async () => {}, log: () => {} }));
    assert.equal(calls, 1);
    calls = 0;
    await assert.rejects(withRetry('x', async () => { calls++; throw Object.assign(new Error('q'), { status: 429 }); }, { attempts: 3, sleep: async () => {}, log: () => {} }));
    assert.equal(calls, 3);
  });

  test('withRetry respects the run budget: no retry that would run past it', async () => {
    let t = 0;
    setRunBudget(1, 0); // 60 秒
    let calls = 0;
    await assert.rejects(
      withRetry('x', async () => { calls++; t += 40_000; throw Object.assign(new Error('q'), { status: 429 }); }, { sleep: async (ms) => void (t += ms), log: () => {}, now: () => t }),
      BudgetExceededError
    );
    assert.equal(calls, 1, 'after 40 s, waiting ~15 s + 30 s for one more call does not fit in 60 s');
    assert.equal(remainingMs(70_000), -10_000);
    setRunBudget(Number.POSITIVE_INFINITY);
  });

  test('default attempts are 4 (3 retries)', async () => {
    let calls = 0;
    await assert.rejects(withRetry('x', async () => { calls++; throw Object.assign(new Error('q'), { status: 429 }); }, { sleep: async () => {}, log: () => {} }));
    assert.equal(calls, 4);
  });

  test('callTimeoutMs shrinks to the remaining budget but never below 10 s', () => {
    setRunBudget(10, 0); // 600 秒
    assert.equal(callTimeoutMs(120_000, 0), 120_000);
    assert.equal(callTimeoutMs(120_000, 540_000), 45_000);
    assert.equal(callTimeoutMs(120_000, 599_000), 10_000);
    setRunBudget(Number.POSITIVE_INFINITY);
  });
});
