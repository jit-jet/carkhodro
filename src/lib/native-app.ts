import type { UserRole } from '@/generated/prisma_client';

const APP_MARKER = 'CarkhodroCapacitor/1';

export const APP_PARTNER_ONLY_MESSAGE = 'اپلیکیشن موبایل مخصوص همکاران است.';
export const APP_PARTNER_PENDING_MESSAGE =
  'درخواست همکاری شما ثبت شد. پس از تأیید مدیریت می‌توانید وارد اپلیکیشن شوید.';

export function isMobileAppUserAgent(userAgent: string | null): boolean {
  return Boolean(userAgent?.includes(APP_MARKER));
}

/** The Android WebView appends this marker to its normal Android user agent. */
export function isAndroidAppUserAgent(userAgent: string | null): boolean {
  return Boolean(userAgent?.includes('Android') && isMobileAppUserAgent(userAgent));
}

/** Return a route only when the mobile app must leave the requested page. */
export function mobileAppRedirect(pathname: string, role: UserRole | null): string | null {
  if (pathname === '/downloads/android' || pathname === '/api/native/release') return null;

  if (role === 'WHOLESALE') {
    return ['/login', '/signup'].includes(pathname)
      ? '/dashboard'
      : null;
  }

  if (pathname === '/login') return null;
  if (!role && ['/signup', '/rules', '/api/auth/clear-session'].includes(pathname)) return null;
  return '/login';
}
