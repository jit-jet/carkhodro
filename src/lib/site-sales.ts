import type { Prisma, Storefront } from '@/generated/prisma_client';

// The order's original storefront takes precedence over subsequent role changes.
// Historical site orders did not record it, so fall back to the customer role.
export function salesChannel(store: Storefront): Prisma.OrderWhereInput {
  const wholesaleRoles = ['WHOLESALE', 'WHOLESALE_PENDING'] as const;
  return { OR: [
    { storefront: store },
    { storefront: null, user: { role: store === 'WHOLESALE'
      ? { in: [...wholesaleRoles] }
      : { notIn: [...wholesaleRoles] } } },
  ] };
}

export function siteSalesWhere(start: Date, end: Date): Prisma.OrderWhereInput {
  return {
    source: 'ONLINE',
    invoiceType: 0,
    createdAt: { gte: start, lt: end },
    status: { notIn: ['CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_MANAGER', 'ARCHIVED'] },
    paymentStatus: { notIn: ['FAILED', 'REFUNDED'] },
  };
}
