import assert from 'node:assert/strict';
import test from 'node:test';
import { mobileAppRedirect, isAndroidAppUserAgent, isMobileAppUserAgent } from './native-app';

test('identifies only the Android app user agent', () => {
  assert.equal(isAndroidAppUserAgent('Mozilla/5.0 (Linux; Android 14) CarkhodroCapacitor/1'), true);
  assert.equal(isAndroidAppUserAgent('Mozilla/5.0 (Linux; Android 14)'), false);
  assert.equal(isAndroidAppUserAgent('Mozilla/5.0 (iPhone) CarkhodroCapacitor/1'), false);
  assert.equal(isAndroidAppUserAgent(null), false);
});

test('identifies the native app on Android and iOS', () => {
  assert.equal(isMobileAppUserAgent('Mozilla/5.0 (Linux; Android 14) CarkhodroCapacitor/1'), true);
  assert.equal(isMobileAppUserAgent('Mozilla/5.0 (iPhone) CarkhodroCapacitor/1'), true);
  assert.equal(isMobileAppUserAgent('Mozilla/5.0 (iPhone)'), false);
  assert.equal(isMobileAppUserAgent(null), false);
});

test('allows app guests to log in or sign up and lets partners use app routes', () => {
  assert.equal(mobileAppRedirect('/', null), '/login');
  assert.equal(mobileAppRedirect('/products', null), '/login');
  assert.equal(mobileAppRedirect('/login', null), null);
  assert.equal(mobileAppRedirect('/signup', null), null);
  assert.equal(mobileAppRedirect('/rules', null), null);
  assert.equal(mobileAppRedirect('/api/auth/clear-session', null), null);
  assert.equal(mobileAppRedirect('/', 'WHOLESALE'), null);
  assert.equal(mobileAppRedirect('/login', 'WHOLESALE'), '/dashboard');
  assert.equal(mobileAppRedirect('/signup', 'WHOLESALE'), '/dashboard');
  assert.equal(mobileAppRedirect('/products', 'WHOLESALE'), null);
});

test('keeps non-partner accounts off app pages', () => {
  assert.equal(mobileAppRedirect('/dashboard', 'RETAIL'), '/login');
  assert.equal(mobileAppRedirect('/login', 'RETAIL'), null);
  assert.equal(mobileAppRedirect('/signup', 'RETAIL'), '/login');
  assert.equal(mobileAppRedirect('/dashboard', 'WHOLESALE_PENDING'), '/login');
  assert.equal(mobileAppRedirect('/dashboard', 'ADMIN'), '/login');
});

test('allows public Android downloads without opening other download paths', () => {
  for (const role of [null, 'WHOLESALE', 'WHOLESALE_PENDING', 'RETAIL', 'ADMIN', 'SUPPORT'] as const) {
    assert.equal(mobileAppRedirect('/downloads/android', role), null);
    assert.equal(mobileAppRedirect('/api/native/release', role), null);
  }
  assert.equal(mobileAppRedirect('/downloads/android/private', null), '/login');
  assert.equal(mobileAppRedirect('/downloads/other', null), '/login');
  assert.equal(mobileAppRedirect('/api/native/release/private', null), '/login');
});
