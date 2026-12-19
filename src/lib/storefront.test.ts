import test from 'node:test';
import assert from 'node:assert/strict';
import { accountStore, brandText, catalogueRole, storeForHost, storeOrigin } from './storefront';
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

test('same SKU gets the domain price and guests cannot read partner rates', () => {
  const product = { wholesalePrice: 123456, retailPriceDiffPct: 25, retailDiscountPct: 10 };
  for (const role of [null, 'RETAIL', 'WHOLESALE_PENDING', 'WHOLESALE'] as const) {
    assert.equal(resolveProductPrice(product, catalogueRole('RETAIL', role)).finalPrice, 139000);
    const wholesale = resolveProductPrice(product, catalogueRole('WHOLESALE', role));
    assert.equal(wholesale.finalPrice, role?.startsWith('WHOLESALE') ? 123456 : 0);
  }
});

test('existing copy is rebranded exactly once', () => {
  assert.equal(brandText('کارخودرو، کار خودرو، همکارخودرو', 'همکارخودرو'), 'همکارخودرو، همکارخودرو، همکارخودرو');
});
