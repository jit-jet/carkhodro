import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMarkup, editorMarkup } from './category-markup';
import { markupWhere } from './retail-markup';
const rules = { general: 25, categories: { 1: 0, 2: 15.75 } };
test('panel and imported products use the same category, general and zero defaults', () => {
  assert.deepEqual(resolveMarkup(rules, 1), {
    retailPriceDiffPct: 0,
    markupSource: 'CATEGORY',
  });
  assert.deepEqual(resolveMarkup(rules, 2), {
    retailPriceDiffPct: 15.75,
    markupSource: 'CATEGORY',
  });
  assert.deepEqual(resolveMarkup(rules, 3), {
    retailPriceDiffPct: 25,
    markupSource: 'GENERAL',
  });
  assert.equal(
    resolveMarkup({ ...rules, general: 0 }, 3).retailPriceDiffPct,
    0
  );
  assert.deepEqual(resolveMarkup(rules, 2, 0), {
    retailPriceDiffPct: 0,
    markupSource: 'MANUAL',
  });
  assert.equal(resolveMarkup(rules, 2, 25).markupSource, 'MANUAL');
});
test('existing markups are not recalculated by changing a rule or unrelated edits', () => {
  for (const markupSource of [
    'LEGACY',
    'BULK',
    'MANUAL',
    'CATEGORY',
    'GENERAL',
  ] as const) {
    const row = { markupSource, categoryId: 2, retailPriceDiffPct: 13.12 };
    assert.equal(editorMarkup(rules, 2, row), row);
    assert.equal(
      editorMarkup(rules, 1, row).retailPriceDiffPct,
      ['GENERAL', 'CATEGORY'].includes(markupSource) ? 0 : 13.12
    );
    assert.equal(
      editorMarkup(rules, 3, row).retailPriceDiffPct,
      ['GENERAL', 'CATEGORY'].includes(markupSource) ? 25 : 13.12
    );
  }
});
test('safe category preview excludes historical and explicit overrides', () => {
  assert.deepEqual(
    markupWhere({ kind: 'category', value: '2', automaticOnly: true }),
    { categoryId: 2, markupSource: { in: ['GENERAL', 'CATEGORY'] } }
  );
  assert.equal(
    markupWhere({ kind: 'all', value: '', automaticOnly: true }),
    null
  );
  assert.deepEqual(
    markupWhere({ kind: 'category', value: '2', automaticOnly: false }),
    { categoryId: 2 }
  );
});
