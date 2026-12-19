'use server';

/**
 * Partner cart / invoice-builder Server Actions («سبد خرید» → «ثبت فاکتور»).
 * ──────────────────────────────────────────────────────────────────────────
 * The partner cart is the same per-user `Cart` the storefront uses, re-read here
 * with wholesale pricing applied (list price + role-based discount per line).
 * Writes go through the same `cart_items` table; `submitInvoice` turns the cart
 * into an `Order` (snapshotting the partner's saved address, freezing per-line
 * list price + discount, decrementing stock and clearing the cart).
 *
 * Product lookup for "search & add to invoice" REUSES the existing typo-tolerant
 * pg_trgm search (`searchProducts`) and only enriches the ranked hits with the
 * extra columns the modal shows — it does not introduce a second search.
 *
 * Per-user / dynamic (session cookie) — never cached.
 */

import { revalidatePath, updateTag } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/src/lib/prisma';
import { ok, fail, safeQuery, runMutation, type ActionResult } from '@/src/lib/result';
import { getCurrentUser } from '@/src/lib/session';
import { searchProducts } from '@/actions/search';
import { tags } from '@/actions/cache-tags';
import { PAYMENT_TERMS } from '@/src/lib/dashboard-options';
import {
  resolveProductPrice,
  netLineTotal,
  netLineTotalBigInt,
} from '@/src/lib/pricing';
import { pricingFieldsFromProduct } from '@/src/lib/serializers';
import {
  pricingRoleFromUser,
  mergeCartQuantity,
  clampOrderQuantity,
  canUseDashboardCart,
} from '@/src/lib/user-role';
import {
  isCallForPriceForRole,
  CALL_FOR_PRICE_BLOCKED_MSG,
} from '@/src/lib/call-for-price';
import {
  saveNewWholesaleInvoice,
  type WholesaleInvoiceDraft,
} from '@/src/lib/hesabfa/invoices';
import { queueAdminOrderNotification } from '@/src/lib/order-notification';
import { queueCustomerNotification } from '@/src/lib/customer-notification';
import {
  resolveDiscountForCheckout,
  incrementDiscountUsage,
} from '@/actions/discount-checkout';
import type { DiscountCartLine } from '@/src/lib/apply-discount-code';
import type { UserRole, Prisma } from '@/generated/prisma_client';
import type {
  DashboardCartVM,
  DashboardCartLineVM,
  InvoiceSearchResultVM,
} from '@/src/lib/dashboard-types';

const EMPTY_CART: DashboardCartVM = { id: '', lines: [], subtotalToman: 0, totalItems: 0 };
const ACCOUNTING_ERROR =
  'در اتصال با سیستم حسابداری مشکلی پیش آمده است. لطفاً با پشتیبانی تماس بگیرید.';
const LOCAL_ORDER_ERROR =
  'فاکتور در سیستم حسابداری ثبت شد، اما ثبت سفارش کامل نشد. لطفاً با پشتیبانی تماس بگیرید.';

const cartArgs = {
  include: {
    items: {
      orderBy: { addedAt: 'asc' as const },
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            wholesalePrice: true,
            cashDiscountPct: true,
            retailPriceDiffPct: true,
            retailDiscountPct: true,
            stock: true,
            callForPriceRetail: true,
            callForPriceWholesale: true,
          },
        },
      },
    },
  },
} satisfies Prisma.CartDefaultArgs;

async function loadDashboardCart(userId: string, role: UserRole): Promise<DashboardCartVM> {
  const cart = await prisma.cart.findUnique({ where: { userId }, ...cartArgs });
  if (!cart) return EMPTY_CART;

  const pricingRole = pricingRoleFromUser(role);
  const lines: DashboardCartLineVM[] = cart.items.map((item) => {
    const fields = pricingFieldsFromProduct(item.product);
    const resolved = resolveProductPrice(fields, pricingRole);
    const callForPrice = isCallForPriceForRole(
      {
        callForPriceRetail: item.product.callForPriceRetail,
        callForPriceWholesale: item.product.callForPriceWholesale,
      },
      pricingRole,
    );
    return {
      id: item.id,
      productId: item.productId,
      sku: item.product.sku,
      name: item.product.name,
      unitPriceToman: resolved.basePrice,
      discountPct: resolved.discountPct,
      cashDiscountPct: Number(item.product.cashDiscountPct),
      quantity: item.quantity,
      stock: item.product.stock,
      callForPrice,
      lineTotalToman: callForPrice
        ? 0
        : netLineTotal(resolved.basePrice, item.quantity, resolved.discountPct),
    };
  });

  return {
    id: cart.id,
    lines,
    subtotalToman: lines.reduce((sum, l) => sum + l.lineTotalToman, 0),
    totalItems: lines.reduce((sum, l) => sum + l.quantity, 0),
  };
}

export async function getDashboardCart(): Promise<DashboardCartVM> {
  const user = await getCurrentUser();
  if (!user || !canUseDashboardCart(user.role)) return EMPTY_CART;
  return safeQuery('getDashboardCart', () => loadDashboardCart(user.id, user.role), EMPTY_CART);
}

export async function addToInvoice(
  productId: string,
  quantity = 1,
): Promise<ActionResult<DashboardCartVM>> {
  return runMutation('addToInvoice', async () => {
    const user = await getCurrentUser();
    if (!user) return fail('برای افزودن به فاکتور وارد شوید.');
    if (!canUseDashboardCart(user.role)) {
      return fail('این بخش فقط برای همکاران عمده‌فروشی است.');
    }

    const qty = Math.max(1, Math.round(quantity));
    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: {
        stock: true,
        callForPriceRetail: true,
        callForPriceWholesale: true,
      },
    });
    if (!product) return fail('محصول یافت نشد.');
    if (product.stock < 1) return fail('این محصول موجود نیست.');

    const role = pricingRoleFromUser(user.role);
    if (
      isCallForPriceForRole(
        {
          callForPriceRetail: product.callForPriceRetail,
          callForPriceWholesale: product.callForPriceWholesale,
        },
        role,
      )
    ) {
      return fail(CALL_FOR_PRICE_BLOCKED_MSG);
    }

    const cart = await prisma.cart.upsert({
      where: { userId: user.id },
      create: { userId: user.id },
      update: {},
      select: { id: true },
    });
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId } },
      select: { quantity: true },
    });
    const nextQty = mergeCartQuantity(existing?.quantity ?? 0, qty, product.stock, role);
    await prisma.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      create: { cartId: cart.id, productId, quantity: nextQty },
      update: { quantity: nextQty },
    });

    revalidatePath('/dashboard/cart');
    revalidatePath('/dashboard');
    return ok(await loadDashboardCart(user.id, user.role));
  });
}

export async function setInvoiceLineQty(
  itemId: string,
  quantity: number,
): Promise<ActionResult<DashboardCartVM>> {
  return runMutation('setInvoiceLineQty', async () => {
    const user = await getCurrentUser();
    if (!user) return fail('ابتدا وارد شوید.');
    if (!canUseDashboardCart(user.role)) {
      return fail('این بخش فقط برای همکاران عمده‌فروشی است.');
    }

    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, cart: { userId: user.id } },
      include: { product: { select: { stock: true } } },
    });
    if (!item) return fail('ردیف فاکتور یافت نشد.');
    if (item.product.stock < 1) return fail('این محصول موجود نیست.');

    const role = pricingRoleFromUser(user.role);
    const qty = clampOrderQuantity(Math.round(quantity), item.product.stock, role);
    await prisma.cartItem.update({ where: { id: itemId }, data: { quantity: qty } });

    revalidatePath('/dashboard/cart');
    return ok(await loadDashboardCart(user.id, user.role));
  });
}

export async function removeInvoiceLines(
  itemIds: string[],
): Promise<ActionResult<DashboardCartVM>> {
  return runMutation('removeInvoiceLines', async () => {
    const user = await getCurrentUser();
    if (!user) return fail('ابتدا وارد شوید.');
    if (!canUseDashboardCart(user.role)) {
      return fail('این بخش فقط برای همکاران عمده‌فروشی است.');
    }
    if (itemIds.length === 0) return ok(await loadDashboardCart(user.id, user.role));

    await prisma.cartItem.deleteMany({
      where: { id: { in: itemIds }, cart: { userId: user.id } },
    });

    revalidatePath('/dashboard/cart');
    revalidatePath('/dashboard');
    return ok(await loadDashboardCart(user.id, user.role));
  });
}

/** Map raw product rows to the invoice-modal shape, applying the role discount. */
function toSearchResult(
  rows: {
    id: string;
    sku: string;
    name: string;
    wholesalePrice: bigint;
    cashDiscountPct: Prisma.Decimal;
    retailPriceDiffPct: Prisma.Decimal;
    retailDiscountPct: Prisma.Decimal;
    unit: string;
    stock: number;
    callForPriceRetail: boolean;
    callForPriceWholesale: boolean;
  }[],
  role: UserRole,
): InvoiceSearchResultVM[] {
  const pricingRole = pricingRoleFromUser(role);
  return rows.map((r) => {
    const resolved = resolveProductPrice(pricingFieldsFromProduct(r), pricingRole);
    const callForPrice = isCallForPriceForRole(
      {
        callForPriceRetail: r.callForPriceRetail,
        callForPriceWholesale: r.callForPriceWholesale,
      },
      pricingRole,
    );
    return {
      id: r.id,
      sku: r.sku,
      name: r.name,
      priceToman: resolved.finalPrice,
      discountPct: callForPrice ? 0 : resolved.discountPct,
      cashDiscountPct: Number(r.cashDiscountPct),
      unit: r.unit?.trim() || 'عدد',
      stock: r.stock,
      callForPrice,
    };
  });
}

const searchSelect = {
  id: true,
  sku: true,
  name: true,
  wholesalePrice: true,
  cashDiscountPct: true,
  retailPriceDiffPct: true,
  retailDiscountPct: true,
  unit: true,
  stock: true,
  callForPriceRetail: true,
  callForPriceWholesale: true,
} satisfies Prisma.ProductSelect;

/**
 * "Search & add to invoice" lookup — reuses the typo-tolerant pg_trgm ranking in
 * `searchProducts`, then hydrates the ranked hits with the unit/discount
 * columns the modal needs (preserving the search ranking order).
 */
export async function searchInvoiceProducts(
  query: string,
): Promise<InvoiceSearchResultVM[]> {
  const user = await getCurrentUser();
  if (!user || !canUseDashboardCart(user.role)) return [];

  return safeQuery(
    'searchInvoiceProducts',
    async () => {
      const ranked = await searchProducts(query, 14);
      const ids = ranked.map((p) => p.id);
      if (ids.length === 0) return [];

      const rows = await prisma.product.findMany({
        where: { id: { in: ids } },
        select: searchSelect,
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      const ordered = ids
        .map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => r != null);
      return toSearchResult(ordered, user.role);
    },
    [],
  );
}

/** Distinct products the partner has bought before — "add from previous purchases". */
export async function getPreviousPurchaseProducts(): Promise<InvoiceSearchResultVM[]> {
  const user = await getCurrentUser();
  if (!user || !canUseDashboardCart(user.role)) return [];

  return safeQuery(
    'getPreviousPurchaseProducts',
    async () => {
      const purchased = await prisma.orderItem.findMany({
        where: { order: { userId: user.id } },
        select: { productId: true },
        distinct: ['productId'],
      });
      const ids = purchased
        .map((p) => p.productId)
        .filter((id): id is string => id != null);
      if (ids.length === 0) return [];

      const rows = await prisma.product.findMany({
        where: { id: { in: ids }, isActive: true },
        select: searchSelect,
        orderBy: { name: 'asc' },
      });
      return toSearchResult(rows, user.role);
    },
    [],
  );
}

/**
 * Place the partner invoice from the current cart («ثبت فاکتور»).
 * Save the invoice in Hesabfa first, then create the linked local order and
 * update stock, coupon usage and cart in one database transaction.
 * Requires a completed profile address.
 */
export async function submitInvoice(input: {
  paymentTerms: string;
  notes?: string;
  discountCode?: string | null;
}): Promise<ActionResult<{ id: string; invoiceNumber: string }>> {
  return runMutation('submitInvoice', async () => {
    const user = await getCurrentUser();
    if (!user) return fail('برای ثبت فاکتور وارد شوید.');
    if (!canUseDashboardCart(user.role)) {
      return fail('ثبت فاکتور فقط برای همکاران عمده‌فروشی امکان‌پذیر است.');
    }

    const paymentTerms = (PAYMENT_TERMS as readonly string[]).includes(input.paymentTerms)
      ? input.paymentTerms
      : PAYMENT_TERMS[0];

    const [cart, address, shipping] = await Promise.all([
      prisma.cart.findUnique({
        where: { userId: user.id },
        include: {
          items: {
            include: {
              product: {
                include: {
                  compatibilities: {
                    select: {
                      carModelId: true,
                      carModel: { select: { carBrandId: true } },
                    },
                  },
                },
              },
            },
          },
        },
      }),
      prisma.address.findFirst({
        where: { userId: user.id },
        orderBy: { isDefault: 'desc' },
        include: { city: { include: { province: true } } },
      }),
      prisma.shippingOption.findFirst({
        where: { method: 'STANDARD' },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    if (!cart || cart.items.length === 0) return fail('سبد خرید شما خالی است.');

    for (const item of cart.items) {
      if (item.product.stock < 1) {
        return fail(`«${item.product.name}» در حال حاضر ناموجود است.`);
      }
      if (
        isCallForPriceForRole(
          {
            callForPriceRetail: item.product.callForPriceRetail,
            callForPriceWholesale: item.product.callForPriceWholesale,
          },
          pricingRoleFromUser(user.role),
        )
      ) {
        return fail(`«${item.product.name}» ${CALL_FOR_PRICE_BLOCKED_MSG}`);
      }
    }

    const pricingRole = pricingRoleFromUser(user.role);
    const lineItems = cart.items.map((item) => {
      const pricing = resolveProductPrice(
        {
          wholesalePrice: item.product.wholesalePrice,
          cashDiscountPct: item.product.cashDiscountPct,
          retailPriceDiffPct: item.product.retailPriceDiffPct,
          retailDiscountPct: item.product.retailDiscountPct,
        },
        pricingRole,
      );
      return {
        productId: item.productId,
        productName: item.product.name,
        productSku: item.product.sku,
        priceAtPurchase: BigInt(pricing.basePrice),
        discountPct: pricing.discountPct,
        quantity: item.quantity,
      };
    });

    const discountLines: DiscountCartLine[] = cart.items.map((item, idx) => {
      const carModelIds = item.product.compatibilities.map((c) => c.carModelId);
      const carBrandIds = [
        ...new Set(item.product.compatibilities.map((c) => c.carModel.carBrandId)),
      ];
      return {
        productId: item.product.id,
        categoryId: item.product.categoryId,
        partsBrandId: item.product.partsBrandId,
        carBrandIds,
        carModelIds,
        lineTotal: Number(
          netLineTotalBigInt(
            lineItems[idx].priceAtPurchase,
            lineItems[idx].quantity,
            lineItems[idx].discountPct,
          ),
        ),
      };
    });

    const subtotal = lineItems.reduce(
      (sum, l) => sum + netLineTotalBigInt(l.priceAtPurchase, l.quantity, l.discountPct),
      BigInt(0),
    );

    const discountResult = await resolveDiscountForCheckout(
      input.discountCode,
      discountLines,
      BigInt(0),
      subtotal,
      user.id,
      user.role,
    );
    if (!discountResult.ok) return fail(discountResult.error);
    const applied = discountResult.data;
    const discountAmount = applied ? BigInt(applied.discountAmount) : BigInt(0);
    const totalAmount = subtotal - discountAmount;
    if (totalAmount < BigInt(0)) return fail('مبلغ نهایی فاکتور نامعتبر است.');

    // Reserve an internal order reference. Hesabfa assigns the displayed invoice Number.
    const [reserved] = await prisma.$queryRaw<Array<{ orderNumber: number }>>`
      SELECT nextval(pg_get_serial_sequence('orders', 'order_number'))::integer AS "orderNumber"
    `;
    const draft: WholesaleInvoiceDraft = {
      id: randomUUID(),
      orderNumber: reserved.orderNumber,
      userId: user.id,
      user: {
        role: user.role,
        hesabfaCode: user.hesabfaCode,
        firstName: user.firstName,
        lastName: user.lastName,
      },
      items: lineItems.map((item) => ({ ...item, taxAmount: BigInt(0) })),
      paidAt: null,
      createdAt: new Date(),
      shippingCost: BigInt(0),
      discountAmount,
      discountCode: applied?.code ?? null,
      notes: input.notes?.trim() || null,
      status: 'AWAITING_CONFIRMATION',
      hesabfaCode: null,
    };

    let hesabfaInvoice: Awaited<ReturnType<typeof saveNewWholesaleInvoice>> | null = null;
    try {
      hesabfaInvoice = await saveNewWholesaleInvoice(draft);
    } catch (err) {
      console.error('[submitInvoice] Hesabfa invoice failed', {
        orderId: draft.id,
        orderNumber: draft.orderNumber,
        error: err,
      });
      return fail(ACCOUNTING_ERROR);
    }
    if (!hesabfaInvoice) return fail(ACCOUNTING_ERROR);

    try {
      const linked = await prisma.order.findFirst({
        where: {
          OR: [
            { hesabfaCode: hesabfaInvoice.code },
            ...(hesabfaInvoice.id != null ? [{ hesabfaId: hesabfaInvoice.id }] : []),
          ],
        },
        select: { id: true },
      });
      if (linked) {
        console.error('[submitInvoice] Hesabfa invoice number is already linked', {
          orderId: draft.id,
          orderNumber: draft.orderNumber,
          invoice: hesabfaInvoice,
          linkedOrderId: linked.id,
        });
        return fail(LOCAL_ORDER_ERROR);
      }
    } catch (err) {
      console.error('[submitInvoice] Hesabfa invoice saved but link check failed', {
        orderId: draft.id,
        orderNumber: draft.orderNumber,
        invoice: hesabfaInvoice,
        error: err,
      });
      return fail(LOCAL_ORDER_ERROR);
    }

    let order: { id: string };
    try {
      order = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            storefront: 'WHOLESALE',
            id: draft.id,
            orderNumber: draft.orderNumber,
            userId: user.id,
            addressId: address?.id ?? null,
            shippingOptionId: shipping?.id ?? null,
            paymentMethod: 'COD',
            paymentTerms,
            status: 'AWAITING_CONFIRMATION',
            snapshotProvince: address?.city.province.name ?? '',
            snapshotCity: address?.city.name ?? '',
            snapshotStreet: address?.street ?? '',
            snapshotPostalCode: address?.postalCode ?? '',
            subtotal,
            shippingCost: BigInt(0),
            taxAmount: BigInt(0),
            discountAmount,
            discountCode: applied?.code ?? null,
            discountCodeId: applied?.discountCodeId ?? null,
            totalAmount,
            notes: input.notes?.trim() || null,
            hesabfaCode: hesabfaInvoice.code,
            accountBalanceSnapshotRial: hesabfaInvoice.accountBalanceSnapshotRial,
            hesabfaId: hesabfaInvoice.id,
            hesabfaSyncedAt: new Date(),
            items: { create: lineItems },
          },
          select: { id: true },
        });

        if (applied) {
          await incrementDiscountUsage(tx, applied.discountCodeId);
        }

        for (const item of cart.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { decrement: item.quantity },
              saleCount: { increment: item.quantity },
            },
          });
        }
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        return created;
      });
    } catch (err) {
      console.error('[submitInvoice] Hesabfa invoice saved but local order failed', {
        orderId: draft.id,
        orderNumber: draft.orderNumber,
        invoice: hesabfaInvoice,
        error: err,
      });
      return fail(LOCAL_ORDER_ERROR);
    }

    updateTag(tags.products);
    for (const item of cart.items) updateTag(tags.product(item.productId));

    revalidatePath('/cart');
    revalidatePath('/dashboard/cart');
    revalidatePath('/dashboard/orders');
    revalidatePath('/dashboard');
    queueAdminOrderNotification(order.id, 'WHOLESALE_INVOICE');
    queueCustomerNotification('WHOLESALE_INVOICE_SUBMITTED', order.id);
    return ok({ id: order.id, invoiceNumber: hesabfaInvoice.code });
  });
}
