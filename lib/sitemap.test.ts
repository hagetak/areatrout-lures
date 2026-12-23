import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { toValidDate } from './sitemap';

describe('toValidDate', () => {
  test('returns Date object for valid ISO 8601 strings', () => {
    const isoString = '2026-12-08T00:00:00.000Z';
    const result = toValidDate(isoString);
    assert.ok(result instanceof Date);
    assert.equal(result.toISOString(), isoString);

    const dateOnly = '2026-03-15';
    const resultDateOnly = toValidDate(dateOnly);
    assert.ok(resultDateOnly instanceof Date);
    assert.ok(!Number.isNaN(resultDateOnly.getTime()));
  });

  test('returns undefined for undefined, null, or empty string', () => {
    assert.equal(toValidDate(undefined), undefined);
    assert.equal(toValidDate(null as unknown as undefined), undefined);
    assert.equal(toValidDate(''), undefined);
    assert.equal(toValidDate('   '), undefined);
  });

  test('returns undefined for non-string values', () => {
    assert.equal(toValidDate(123 as unknown as string), undefined);
    assert.equal(toValidDate({} as unknown as string), undefined);
  });

  test('returns undefined for invalid date strings', () => {
    assert.equal(toValidDate('invalid-date-string'), undefined);
    assert.equal(toValidDate('not-a-date'), undefined);
    assert.equal(toValidDate('2026-99-99'), undefined);
  });
});
