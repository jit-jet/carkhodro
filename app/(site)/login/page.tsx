/**
 * Login Page — Phone → OTP flow
 * ────────────────────────────
 * Static shell + Suspense: session/`searchParams`/`cookies` are request-time
 * (Cache Components), so they live in a child boundary. Valid session →
 * redirect; stale cookie after revoke → `/api/auth/clear-session`; else OTP UI.
 */

import { Suspense } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import AuthCard from '@/src/components/auth/AuthCard';
import AppUnavailableLogout from '@/src/components/auth/AppUnavailableLogout';
import LoginFlow from '@/src/components/auth/LoginFlow';
import { getPublicSiteSettings } from '@/actions/site-settings';
import { getCurrentUser, SESSION_COOKIE } from '@/src/lib/session';
import { safeInternalPath } from '@/src/lib/safe-internal-path';
import { resolvedLogoUrl, resolvedSiteName } from '@/src/lib/site-branding';
import {
  APP_PARTNER_ONLY_MESSAGE,
  APP_PARTNER_PENDING_MESSAGE,
  isMobileAppUserAgent,
} from '@/src/lib/native-app';

interface Props {
  searchParams: Promise<{ redirect?: string }>;
}

function LoginFallback() {
  return (
    <AuthCard
      title="ورود به حساب کاربری"
      subtitle="شماره موبایل خود را وارد کنید."
    >
      <div className="h-40" />
    </AuthCard>
  );
}

export default function LoginPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginGate searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginGate({ searchParams }: Props) {
  const { redirect: redirectParam } = await searchParams;
  const redirectTo = safeInternalPath(redirectParam, '/dashboard');

  const [user, settings, requestHeaders] = await Promise.all([
    getCurrentUser(),
    getPublicSiteSettings(),
    headers(),
  ]);
  const mobileApp = isMobileAppUserAgent(requestHeaders.get('user-agent'));
  if (user) {
    if (mobileApp && user.role !== 'WHOLESALE') {
      return (
        <AuthCard title="دسترسی به اپلیکیشن فعال نیست">
          <p className="mb-6 text-center text-sm leading-7 text-gray-600">
            {user.role === 'WHOLESALE_PENDING'
              ? APP_PARTNER_PENDING_MESSAGE
              : APP_PARTNER_ONLY_MESSAGE}
          </p>
          <AppUnavailableLogout />
        </AuthCard>
      );
    }
    redirect(mobileApp ? '/dashboard' : redirectTo);
  }

  // Session row gone / user inactive, but httpOnly cookie still present.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) {
    const next = `/login?redirect=${encodeURIComponent(redirectTo)}`;
    redirect(`/api/auth/clear-session?next=${encodeURIComponent(next)}`);
  }

  return (
    <LoginFlow
      logoUrl={resolvedLogoUrl(settings)}
      siteName={resolvedSiteName(settings)}
      mobileApp={mobileApp}
    />
  );
}

export const metadata = { title: "ورود", description: "ورود به حساب کاربری با شماره همراه و کد تأیید برای پیگیری سفارش‌ها", robots: { index: false, follow: false } };
