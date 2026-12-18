import assert from 'node:assert/strict';
import test from 'node:test';
import { parseAndroidRelease } from './android-release';

test('reads the version of the APK served by the download route', () => {
  assert.deepEqual(parseAndroidRelease({ elements: [
    { outputFile: 'other.apk', versionCode: 99, versionName: '99' },
    { outputFile: 'app-release.apk', versionCode: 2, versionName: '1.1' },
  ] }), { build: 2, version: '1.1' });
});

test('rejects unusable metadata instead of announcing an unavailable update', () => {
  for (const metadata of [null, {}, { elements: [] }, { elements: [{ outputFile: 'app-release.apk', versionCode: 2, versionName: 1.1 }] }, ...[0, -1, 1.5, '2'].map((versionCode) => ({
    elements: [{ outputFile: 'app-release.apk', versionCode, versionName: '1.1' }],
  }))]) {
    assert.throws(() => parseAndroidRelease(metadata));
  }
});
