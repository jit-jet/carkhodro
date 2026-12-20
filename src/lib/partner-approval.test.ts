import assert from 'node:assert/strict';
import test from 'node:test';
import { applyRoleToProduct, type ProductVM } from './serializers';
import { canUseRetailCheckout, canUseDashboardCart } from './user-role';
import { isCallForPriceForRole } from './call-for-price';

test('pending applicants cannot purchase in either checkout', () => {
  assert.equal(canUseRetailCheckout('WHOLESALE_PENDING'), false);
  assert.equal(canUseDashboardCart('WHOLESALE_PENDING'), false);
  assert.equal(canUseRetailCheckout('RETAIL'), true);
  assert.equal(canUseRetailCheckout(null), true);
  assert.equal(canUseDashboardCart('WHOLESALE'), true);
});

test('wholesale catalogue prices are public without granting invoice access', () => {
  const product = {
    wholesalePrice: 100_000, cashDiscountPct: 5, retailPriceDiffPct: 25,
    retailDiscountPct: 10, callForPriceRetail: false, callForPriceWholesale: false,
    stock: 2, price: 113_000, oldPrice: 125_000, discount: 10,
  } as ProductVM;
  assert.equal(applyRoleToProduct(product, 'WHOLESALE_PENDING').price, 100_000);
  assert.equal(applyRoleToProduct(product, 'RETAIL').wholesalePrice, 0);
  const guest = applyRoleToProduct(product, 'WHOLESALE_GUEST');
  assert.equal(guest.price, 100_000);
  assert.equal(guest.callForPrice, false);
  assert.equal(canUseDashboardCart(null), false);
  assert.equal(applyRoleToProduct({ ...product, callForPriceWholesale: true }, 'WHOLESALE_GUEST').callForPrice, true);
  for (const key of ['wholesalePrice', 'cashDiscountPct', 'retailPriceDiffPct', 'retailDiscountPct'] as const) {
    assert.equal(guest[key], 0);
  }
  assert.equal(guest.oldPrice, undefined);
  assert.equal(guest.discount, undefined);
  assert.equal(guest.cashDiscount, undefined);
  assert.equal(product.wholesalePrice, 100_000);
  assert.equal(applyRoleToProduct(product, 'WHOLESALE').price, 100_000);
  assert.equal(applyRoleToProduct(product, 'RETAIL').price, 113_000);
  assert.equal(isCallForPriceForRole(product, 'WHOLESALE_PENDING'), false);
});
