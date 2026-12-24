import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isThrottled, shouldUseFlex, tokenCostFactor, wrapWithFallback } from './geminiFlex';

type Gen = (p: unknown) => Promise<unknown>;
const fakeClient = (fn: Gen) => ({ models: { generateContent: fn } }) as never;

describe('geminiFlex', () => {
  test('shouldUseFlex: GEMINI_SERVICE_TIER=flex かつ global のときだけ', () => {
    assert.equal(shouldUseFlex('global', { GEMINI_SERVICE_TIER: 'flex' }), true);
    assert.equal(shouldUseFlex('global', { GEMINI_SERVICE_TIER: 'FLEX ' }), true);
    assert.equal(shouldUseFlex('us-central1', { GEMINI_SERVICE_TIER: 'flex' }), false);
    assert.equal(shouldUseFlex('global', {}), false);
  });

  test('isThrottled: 429 と RESOURCE_EXHAUSTED だけ', () => {
    assert.equal(isThrottled({ status: 429 }), true);
    assert.equal(isThrottled({ message: '{"status":"RESOURCE_EXHAUSTED"}' }), true);
    assert.equal(isThrottled({ status: 400, message: 'INVALID_ARGUMENT' }), false);
    assert.equal(isThrottled({ status: 503 }), false);
  });

  test('wrapWithFallback: 断られたら標準で1回やり直す', async () => {
    const stats = { calls: 0, fallbacks: 0 };
    const flex = fakeClient(async () => { throw Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 }); });
    const standard = fakeClient(async (p) => ({ from: 'standard', p }));
    wrapWithFallback(flex, standard, stats, () => {});
    const res = (await (flex as { models: { generateContent: Gen } }).models.generateContent('x')) as { from: string };
    assert.equal(res.from, 'standard');
    assert.deepEqual(stats, { calls: 1, fallbacks: 1 });
  });

  test('wrapWithFallback: 429 以外のエラーはそのまま投げる（既存の再試行に任せる）', async () => {
    const stats = { calls: 0, fallbacks: 0 };
    let standardCalled = false;
    const flex = fakeClient(async () => { throw Object.assign(new Error('bad'), { status: 400 }); });
    const standard = fakeClient(async () => { standardCalled = true; return {}; });
    wrapWithFallback(flex, standard, stats, () => {});
    await assert.rejects((flex as { models: { generateContent: Gen } }).models.generateContent('x'));
    assert.equal(standardCalled, false);
    assert.deepEqual(stats, { calls: 1, fallbacks: 0 });
  });

  test('tokenCostFactor: Flex 分は半額、標準でやり直した分は標準', () => {
    assert.equal(tokenCostFactor({ calls: 0, fallbacks: 0 }), 1);
    assert.equal(tokenCostFactor({ calls: 4, fallbacks: 0 }), 0.5);
    assert.equal(tokenCostFactor({ calls: 4, fallbacks: 2 }), 0.75);
  });
});
