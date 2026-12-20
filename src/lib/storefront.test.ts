import test from 'node:test';
import assert from 'node:assert/strict';
import { accountStore, brandText, catalogueRole, storeForHost, storeOrigin, stores, storeLogo } from './storefront';
import { resolveProductPrice } from './pricing';

test('only known hosts select a storefront', () => {
  assert.equal(storeForHost('WWW.CARKHODRO.COM:443'), 'WHOLESALE');
  assert.equal(storeForHost('ordingpart.ir'), 'RETAIL');
  assert.equal(storeForHost('carkhodro.com.example'), null);
  assert.equal(storeForHost(null), null);
  assert.equal(storeOrigin(accountStore('RETAIL')), 'https://ordingpart.ir');
  for (const role of ['WHOLESALE', 'WHOLESALE_PENDING'] as const) {
    assert.equal(storeOrigin(accountStore(role)), 'https://carkhodro.com');
  }
});

test('same SKU gets the domain price regardless of login or account type', () => {
  const product = { wholesalePrice: 123456, retailPriceDiffPct: 25, retailDiscountPct: 10 };
  for (const role of [null, 'ADMIN', 'SUPPORT', 'RETAIL', 'WHOLESALE_PENDING', 'WHOLESALE'] as const) {
    assert.equal(resolveProductPrice(product, catalogueRole('RETAIL', role)).finalPrice, 139000);
    const wholesale = resolveProductPrice(product, catalogueRole('WHOLESALE', role));
    assert.equal(wholesale.finalPrice, 123456);
  }
});

test('existing copy is rebranded exactly once', () => {
  for (const [store, name] of [['WHOLESALE', 'کارخودرو'], ['RETAIL', 'اردینگ پارت']] as const) {
    assert.equal(stores[store].name, name);
    for (const old of ['کارخودرو', 'کار خودرو', 'همکارخودرو', 'اردینگ پارت', 'اردینگ‌پارت']) {
      assert.equal(brandText(old, name), name);
    }
    assert.equal(brandText('حساب همکار', name), 'حساب همکار');
    assert.equal(storeLogo(store, '/storage/settings/new.png'), '/storage/settings/new.png');
  }
  assert.equal(storeLogo('RETAIL', '/logo.png'), '/icons/ordingpart.svg');
  assert.equal(storeLogo('WHOLESALE'), '/logo.png');
});
