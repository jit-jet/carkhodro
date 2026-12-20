import type { Prisma } from '@/generated/prisma_client';

/** Must run inside a transaction: either all customer data is removed or none is. */
export async function deleteUserData(tx: Prisma.TransactionClient, userId: string) {
  const target = await tx.user.findUnique({
    where: { id: userId },
    select: { role: true, phoneNumber: true },
  });
  if (!target) return 'not-found';
  if (target.role === 'ADMIN' || target.role === 'SUPPORT') return 'protected';

  // Lock the account until commit and recheck its role before removing any data.
  const locked = await tx.user.updateMany({
    where: { id: userId, role: target.role },
    data: { isActive: false },
  });
  if (locked.count === 0) return 'changed';

  const orders = await tx.order.findMany({
    where: { userId },
    select: {
      source: true,
      discountCodeId: true,
      items: { select: { productId: true, quantity: true } },
    },
  });
  // Match invoice deletion: imported orders never increment these counters.
  const quantities = new Map<string, number>();
  const couponUses = new Map<string, number>();
  for (const order of orders) {
    if (order.source !== 'ONLINE') continue;
    for (const item of order.items) {
      if (item.productId) {
        quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
      }
    }
    if (order.discountCodeId) {
      couponUses.set(order.discountCodeId, (couponUses.get(order.discountCodeId) ?? 0) + 1);
    }
  }
  for (const [id, quantity] of quantities) {
    await tx.product.updateMany({
      where: { id, saleCount: { gte: quantity } },
      data: { saleCount: { decrement: quantity } },
    });
  }
  for (const [id, count] of couponUses) {
    await tx.discountCode.updateMany({
      where: { id, usedCount: { gte: count } },
      data: { usedCount: { decrement: count } },
    });
  }

  // Orders restrict account deletion; their items and surveys cascade.
  await tx.order.deleteMany({ where: { userId } });
  // Reviews otherwise survive with the author's name via ON DELETE SET NULL.
  await tx.review.deleteMany({ where: { userId } });
  // These records are keyed by phone rather than a user foreign key.
  await tx.otpSession.deleteMany({ where: { phoneNumber: target.phoneNumber } });
  await tx.stockNotification.deleteMany({ where: { phoneNumber: target.phoneNumber } });
  // Cascades addresses, sessions, cart/items, wishlist, comparisons, messages,
  // surveys, price-list requests, suggestions and product visits.
  await tx.user.delete({ where: { id: userId } });
  return 'deleted';
}
