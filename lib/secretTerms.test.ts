import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { findSecretTerms, parseSecretTerms, secretTermsInstruction } from './secretTerms';

describe('secretTerms', () => {
  test('reads terms from the persona comment and the env value', () => {
    const terms = parseSecretTerms('# x\n<!-- 秘匿: なまえ, example.com -->\n本文', 'ブログ名,x');
    assert.deepEqual(terms, ['なまえ', 'example.com', 'ブログ名']);
  });

  test('finds terms regardless of width and case', () => {
    assert.deepEqual(findSecretTerms('詳しくは EXAMPLE．COM へ', ['example.com']), ['example.com']);
    assert.deepEqual(findSecretTerms('関係のない文', ['なまえ']), []);
  });

  test('instruction always forbids self-naming', () => {
    assert.match(secretTermsInstruction([]), /名乗らない/);
    assert.match(secretTermsInstruction(['なまえ']), /なまえ/);
  });
});
