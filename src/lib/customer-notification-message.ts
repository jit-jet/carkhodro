import { stores } from './storefront';
import type { OrderStatus, UserRole } from '@/generated/prisma_client';

export function isWholesaleApprovalTransition(
  role: UserRole,
  previous: OrderStatus,
  next: OrderStatus,
): boolean {
  return role === 'WHOLESALE'
    && (previous === 'NEW' || previous === 'AWAITING_CONFIRMATION')
    && next === 'CONFIRMED_AWAITING_PAYMENT';
}

export function wholesaleActivationMessage(): string {
  return [
    'کاربر گرامی ' + stores.WHOLESALE.name,
    'شما به عنوان همکار تأیید شدید. حساب کاربری شما به «همکار» تغییر یافت.',
    'از این پس می‌توانید فاکتور همکاری ثبت کنید.',
    'carkhodro.com',
  ].join('\n');
}

export function wholesaleInvoiceApprovedMessage(invoiceNumber: string): string {
  return [
    stores.WHOLESALE.name,
    `همکار گرامی، فاکتور ${invoiceNumber} شما تأیید شد.`,
  ].join('\n');
}

export function wholesaleInvoiceSubmittedMessage(invoiceNumber: string): string {
  return [
    stores.WHOLESALE.name,
    '',
    `همکار گرامی،سفارش شما با شماره فاکتور ${invoiceNumber} با موفقیت ثبت شد.`,
  ].join('\n');
}

export function retailPurchasePaidMessage(orderNumber: number): string {
  return [
    stores.RETAIL.name,
    `سفارش شما با شماره فاکتور ${orderNumber} با موفقیت پرداخت و ثبت شد.`,
  ].join('\n');
}
