import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import type { Prisma, UserRole } from '@/generated/prisma_client';
import { deleteUserData } from './delete-user-data';

function fixture(role: UserRole | null = 'RETAIL', lockCount = 1) {
  const remove = () => mock.fn(async (args: unknown) => { void args; return { count: 1 }; });
  const db = {
    user: {
      findUnique: mock.fn(async () => role ? { role, phoneNumber: '09123456789' } : null),
      updateMany: mock.fn(async (args: unknown) => { void args; return { count: lockCount }; }),
      delete: remove(),
    },
    order: {
      findMany: mock.fn(async () => [
        { source: 'ONLINE', discountCodeId: 'coupon', items: [{ productId: 'product', quantity: 2 }] },
        { source: 'ONLINE', discountCodeId: 'coupon', items: [{ productId: 'product', quantity: 3 }, { productId: null, quantity: 1 }] },
        { source: 'OFFLINE', discountCodeId: 'coupon', items: [{ productId: 'product', quantity: 100 }] },
      ]),
      deleteMany: remove(),
    },
    product: { updateMany: remove() },
    discountCode: { updateMany: remove() },
    review: { deleteMany: remove() },
    otpSession: { deleteMany: remove() },
    stockNotification: { deleteMany: remove() },
  };
  return { db, tx: db as unknown as Prisma.TransactionClient };
}

for (const role of ['ADMIN', 'SUPPORT'] as const) {
  test(`refuses to delete a ${role} account before any write`, async () => {
    const { db, tx } = fixture(role);
    assert.equal(await deleteUserData(tx, 'staff'), 'protected');
    assert.equal(db.user.updateMany.mock.callCount(), 0);
    assert.equal(db.order.findMany.mock.callCount(), 0);
    assert.equal(db.user.delete.mock.callCount(), 0);
  });
}

test('a missing account does not trigger deletion', async () => {
  const { db, tx } = fixture(null);
  assert.equal(await deleteUserData(tx, 'missing'), 'not-found');
  assert.equal(db.user.updateMany.mock.callCount(), 0);
  assert.equal(db.order.deleteMany.mock.callCount(), 0);
});

test('a concurrent role change prevents all dependent cleanup', async () => {
  const { db, tx } = fixture('RETAIL', 0);
  assert.equal(await deleteUserData(tx, 'customer'), 'changed');
  assert.deepEqual(db.user.updateMany.mock.calls[0].arguments[0], {
    where: { id: 'customer', role: 'RETAIL' }, data: { isActive: false },
  });
  assert.equal(db.order.findMany.mock.callCount(), 0);
  assert.equal(db.user.delete.mock.callCount(), 0);
});

for (const role of ['RETAIL', 'WHOLESALE', 'WHOLESALE_PENDING'] as const) {
  test(`deletes a ${role} account with scoped cleanup and reverses only online counters`, async () => {
    const { db, tx } = fixture(role);
    assert.equal(await deleteUserData(tx, 'customer'), 'deleted');
    assert.deepEqual(db.product.updateMany.mock.calls.map((call) => call.arguments[0]), [{
      where: { id: 'product', saleCount: { gte: 5 } },
      data: { saleCount: { decrement: 5 } },
    }]);
    assert.deepEqual(db.discountCode.updateMany.mock.calls.map((call) => call.arguments[0]), [{
      where: { id: 'coupon', usedCount: { gte: 2 } },
      data: { usedCount: { decrement: 2 } },
    }]);
    for (const remove of [db.order.deleteMany, db.review.deleteMany]) {
      assert.deepEqual(remove.mock.calls[0].arguments[0], { where: { userId: 'customer' } });
    }
    for (const remove of [db.otpSession.deleteMany, db.stockNotification.deleteMany]) {
      assert.deepEqual(remove.mock.calls[0].arguments[0], { where: { phoneNumber: '09123456789' } });
    }
    assert.deepEqual(db.user.delete.mock.calls[0].arguments[0], { where: { id: 'customer' } });
  });
}

test('cleanup errors escape to the transaction so partial deletion cannot commit', async () => {
  const { db, tx } = fixture();
  db.order.deleteMany.mock.mockImplementation(async () => { throw new Error('database failure'); });
  await assert.rejects(() => deleteUserData(tx, 'customer'), /database failure/);
  assert.equal(db.user.delete.mock.callCount(), 0);
});
