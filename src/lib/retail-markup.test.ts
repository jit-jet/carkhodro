import test from 'node:test';
import assert from 'node:assert/strict';
import { markupWhere, parseMarkup, type MarkupScope } from './retail-markup';

test('markup accepts Persian, Arabic and Latin percentages including zero', () => {
  for (const [input, expected] of [['۰', 0], ['٢٥٫٥', 25.5], [' ۱۲.۷۵ ', 12.75], ['100', 100]] as const) {
    assert.equal(parseMarkup(input), expected);
  }
  for (const bad of ['', ' ', '-1', '1e2', '100.01', '0.001', 'NaN']) assert.equal(parseMarkup(bad), null);
});

test('markup scopes require explicit selection and never widen invalid filters to all products', () => {
  assert.deepEqual(markupWhere({ kind: 'all', value: '' }), {});
  assert.deepEqual(markupWhere({ kind: 'category', value: '3' }), { categoryId: 3 });
  assert.deepEqual(markupWhere({ kind: 'brand', value: '4' }), { partsBrandId: 4 });
  assert.deepEqual(markupWhere({ kind: 'car', value: '5' }), { compatibilities: { some: { carModelId: 5 } } });
  assert.deepEqual(markupWhere({ kind: 'product', value: 'abc' }), { id: 'abc' });
  assert.deepEqual(markupWhere({ kind: 'search', value: ' A_5% ' }), { AND: [{ OR: [
    { name: { contains: 'A\\_5\\%', mode: 'insensitive' } },
    { sku: { contains: 'A\\_5\\%', mode: 'insensitive' } },
  ] }] });
  for (const kind of ['category', 'brand', 'car', 'product', 'search', 'unknown']) {
    assert.equal(markupWhere({ kind, value: ' ' } as MarkupScope), null);
  }
  for (const value of ['0', 'NaN', '-1', '2.1', '999999999999']) assert.equal(markupWhere({ kind: 'car', value }), null);
});
