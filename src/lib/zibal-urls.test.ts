import test from 'node:test';
import assert from 'node:assert/strict';
import { zibalCallbackUrl, zibalResultOrigin } from './zibal/urls';

test('Zibal receives the registered merchant callback, then shoppers return to retail', () => {
  assert.equal(zibalCallbackUrl, 'https://carkhodro.com/api/payment/zibal/callback');
  for (const result of ['success', 'failed']) {
    const path = '/payment/' + result + '?order=sample';
    assert.equal(new URL(path, zibalResultOrigin).href, 'https://ordingpart.ir' + path);
  }
});
