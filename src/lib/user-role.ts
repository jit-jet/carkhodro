/**
 * User-role helpers for pricing and access control.
 * ────────────────────────────────────────────────
 * Catalogue access and invoice approval are independent.
 */

import type { UserRole } from '@/generated/prisma_client';

/** Role used when resolving catalogue / cart prices. */
export type PricingRole = UserRole | 'WHOLESALE_GUEST' | null;

export function isWholesaleUser(role: PricingRole): boolean {
  return role === 'WHOLESALE';
}

export function usesWholesalePrices(role: PricingRole): boolean {
  return role === 'WHOLESALE_GUEST' || role === 'WHOLESALE_PENDING' || isWholesaleUser(role);
}

export function isRetailUser(role: PricingRole): boolean {
  return role === null || role === 'RETAIL';
}

/** Admin and support staff see retail pricing on the storefront. */
export function isStorefrontRetailRole(role: PricingRole): boolean {
  return isRetailUser(role) || role === 'ADMIN' || role === 'SUPPORT';
}

export function pricingRoleFromUser(role: UserRole | undefined | null): UserRole | null {
  return role === 'WHOLESALE_PENDING' ? 'WHOLESALE' : role ?? null;
}

/** Cart page path for the given role. */
export function cartPathForRole(role: PricingRole): '/cart' | '/dashboard/cart' {
  return isWholesaleUser(role) ? '/dashboard/cart' : '/cart';
}

/** Retail storefront cart + checkout (guests included). */
export function canUseRetailCheckout(role: UserRole | undefined | null): boolean {
  return role !== 'WHOLESALE_PENDING' && !isWholesaleUser(role ?? null);
}

export const WHOLESALE_PENDING_MESSAGE = 'برای ثبت فاکتور، تأیید مدیریت لازم است.';

export const WHOLESALE_LOGIN_MESSAGE = 'برای افزودن محصول به سبد خرید ورود/ثب نام کنید.';

/** Dashboard invoice cart — wholesale partners only. */
export function canUseDashboardCart(role: UserRole | undefined | null): boolean {
  return isWholesaleUser(role ?? null);
}

export function isProductInStock(stock: number): boolean {
  return stock >= 1;
}

/** Clamp a line quantity for cart mutations. Wholesale is not capped by stock. */
export function clampOrderQuantity(
  quantity: number,
  stock: number,
  role: PricingRole,
): number {
  const q = Math.max(1, Math.round(quantity));
  if (isWholesaleUser(role)) return q;
  return Math.min(stock, q);
}

/** True when retail quantity was reduced because of available stock. */
export function wasQuantityStockCapped(
  wanted: number,
  applied: number,
  role: PricingRole,
): boolean {
  return isRetailUser(role) && applied < wanted;
}

/** Merge an add-to-cart increment with existing quantity. */
export function mergeCartQuantity(
  existingQty: number,
  addQty: number,
  stock: number,
  role: PricingRole,
): number {
  return clampOrderQuantity(existingQty + addQty, stock, role);
}
