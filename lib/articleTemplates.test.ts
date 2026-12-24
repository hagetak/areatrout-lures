import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { STRUCTURES, getStructure, pickStyles, styleInstruction } from './articleTemplates';

describe('pickStyles', () => {
  test('spreads structures across a batch and only uses ones that fit the type', () => {
    const items = Array.from({ length: 6 }, () => ({ type: 'best-for' as const }));
    const picked = pickStyles(items);
    const ids = picked.map((p) => p.structure);
    const fitting = STRUCTURES.filter((s) => s.fits.includes('best-for')).length;
    assert.equal(new Set(ids).size, Math.min(6, fitting));
    for (const id of ids) assert.ok(getStructure(id).fits.includes('best-for'));
  });

  test('honors a preferred structure when it is not used yet', () => {
    const picked = pickStyles([
      { type: 'versus', preferred: 'qa' },
      { type: 'versus', preferred: 'qa' },
    ]);
    assert.equal(picked[0].structure, 'qa');
    assert.notEqual(picked[1].structure, 'qa');
  });

  test('varies openings and endings', () => {
    const picked = pickStyles(Array.from({ length: 4 }, () => ({ type: 'category' as const })));
    assert.ok(new Set(picked.map((p) => p.opening)).size > 1);
    assert.ok(new Set(picked.map((p) => p.ending)).size > 1);
  });

  test('styleInstruction says whether to add FAQs', () => {
    assert.match(styleInstruction({ structure: 'qa', opening: 0, ending: 0 }), /faqs は空/);
    assert.match(styleInstruction({ structure: 'conclusion-first', opening: 0, ending: 0 }), /faqs を2〜4個/);
  });
});
