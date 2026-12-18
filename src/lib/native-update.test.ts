import assert from 'node:assert/strict';
import test from 'node:test';
import { requiredAndroidUpdate } from './native-update';

test('requires older builds to update using numeric build codes', () => {
  const release = { build: 10, version: '1.10' };
  assert.deepEqual(requiredAndroidUpdate('2', release), release);
});

test('allows equal, newer, and installations without a published release', () => {
  assert.equal(requiredAndroidUpdate('10', { build: 10, version: '1.10' }), null);
  assert.equal(requiredAndroidUpdate('11', { build: 10, version: '1.10' }), null);
  assert.equal(requiredAndroidUpdate('1', null), null);
});

test('rejects malformed responses rather than silently removing the update gate', () => {
  for (const value of [false, 0, '', [], {}, { build: '2', version: '1.1' }, { build: 2, version: '' }, { build: 2, version: 1.1 }]) {
    assert.throws(() => requiredAndroidUpdate('1', value));
  }
  for (const installed of ['', 'NaN', '0', '-1', '1.5']) {
    assert.throws(() => requiredAndroidUpdate(installed, null));
  }
});
