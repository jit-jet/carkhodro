/**
 * Signup Page — Server Component
 * ────────────────────────────────
 * Extracts the `?phone=` query param (set by the login flow after OTP
 * verification) and passes it down to the SignupForm client component.
 *
 * Under Cache Components, `searchParams` / session cookies are request-time,
 * so they stream inside <Suspense> while the card shell ships in the static
 * prerender. In Next.js 16 `searchParams` is a Promise.
 */

import { Suspense } from 'react';
import { requestStore } from '@/src/lib/request-store';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import AuthCard from '@/src/components/auth/AuthCard';
import SignupForm from '@/src/components/auth/SignupForm';
import { getProvinces } from '@/actions/locations';
import { getPublicSiteSettings } from '@/actions/site-settings';
import { getCurrentUser } from '@/src/lib/session';
import { safeInternalPath } from '@/src/lib/safe-internal-path';
import { resolvedLogoUrl, resolvedSiteName } from '@/src/lib/site-branding';
import { isMobileAppUserAgent } from '@/src/lib/native-app';

interface Props {
  searchParams: Promise<{ phone?: string; redirect?: string }>;
}

export default async function SignupPage({ searchParams }: Props) {
  const [provinces, settings] = await Promise.all([
    getProvinces(),
    getPublicSiteSettings(),
  ]);
  const logoUrl = resolvedLogoUrl(settings);
  const siteName = resolvedSiteName(settings);

  return (
    <AuthCard
      title="تکمیل اطلاعات"
      subtitle="برای تکمیل ثبت‌نام، لطفاً اطلاعات زیر را وارد کنید."
      logoUrl={logoUrl}
      siteName={siteName}
    >
      <Suspense fallback={<div className="h-40" />}>
        <SignupGate searchParams={searchParams} provinces={provinces} />
      </Suspense>
    </AuthCard>
  );
}

async function SignupGate({
  searchParams,
  provinces,
}: Props & { provinces: Awaited<ReturnType<typeof getProvinces>> }) {
  const { phone = '', redirect: redirectParam = '/dashboard' } = await searchParams;
  const redirectTo = safeInternalPath(redirectParam, '/dashboard');

  const [user, requestHeaders] = await Promise.all([getCurrentUser(), headers()]);
  const mobileApp = isMobileAppUserAgent(requestHeaders.get('user-agent'));
  if (user) redirect(mobileApp ? '/login' : redirectTo);
  if (mobileApp && !phone) redirect('/login');

  return (
    <SignupForm
      phoneNumber={phone}
      redirectTo={mobileApp ? '/dashboard' : redirectTo}
      provinces={provinces}
      mobileApp={mobileApp}
      wholesale={await requestStore() === 'WHOLESALE'}
    />
  );
}

export const metadata = { title: "ثبت‌نام", robots: { index: false, follow: false } };
