/**
 * Proxy (this Next.js version's renamed `middleware`).
 * ────────────────────────────────────────────────────
 * Optimistic web auth gate: bounces signed-out visitors away from account-only
 * routes before they render. Web requests only check for the *presence* of the
 * session cookie. Mobile app requests also validate the session and partner
 * role before serving a route. The web gate does NOT bounce cookie-holders
 * away from /login|/signup|/admin/login: a revoked session still leaves an
 * httpOnly cookie, and optimistic redirects caused a refresh loop with
 * page-level `redirect('/login')`. Those pages validate the DB session and
 * clear a stale cookie via `/api/auth/clear-session`.
 */

import { storeForHost, storeOrigin, stores } from '@/src/lib/storefront';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { mobileAppRedirect, isMobileAppUserAgent } from '@/src/lib/native-app';

// Inlined (not imported from `src/lib/session`) so the proxy bundle stays free
// of Prisma/`pg` — per the Proxy guidance to avoid shared modules. Keep in sync
// with `SESSION_COOKIE` there.
const SESSION_COOKIE = 'session_token';

/** Routes that require a logged-in customer/partner. */
const PROTECTED_PREFIXES = ['/dashboard', '/checkout', '/wishlist'];

// Kept in sync with `ADMIN_SESSION_COOKIE` in `src/lib/admin-session.ts`. A
// separate cookie from `SESSION_COOKIE` so an admin login never collides with
// (or gets confused for) a customer/partner session in the same browser.
const ADMIN_SESSION_COOKIE = 'admin_session_token';
const ADMIN_LOGIN_PATH = '/admin/login';

/** Auth pages that signed-in customers should not see. */
const AUTH_PAGES = ['/login', '/signup'];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get('host');
  const store = storeForHost(host);
  if (!store) return new NextResponse(null, { status: 421 });
  const origin = host && /^(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    ? 'http://' + host : storeOrigin(store, host);
  if (host?.startsWith('www.')) {
    return NextResponse.redirect(origin + pathname + request.nextUrl.search, 308);
  }
  const localUrl = (path: string) => new URL(path, origin);
  if (store === 'WHOLESALE' && pathname.startsWith('/payment/')) {
    return NextResponse.redirect(storeOrigin('RETAIL', host) + pathname + request.nextUrl.search, 303);
  }
  if (pathname === '/api/auth/transfer') return NextResponse.next();
  if (store === 'RETAIL' && ['/downloads/android', '/api/native/release', '/dashboard/suggest-product'].includes(pathname)) {
    return new NextResponse(null, { status: 404 });
  }
  if (store === 'RETAIL' && pathname === '/dashboard/cart') {
    if (request.method === 'POST') return new NextResponse(null, { status: 403 });
    return NextResponse.redirect(localUrl('/cart'), 303);
  }
  if (store === 'WHOLESALE' && ['/cart', '/checkout'].includes(pathname)) {
    if (request.method === 'POST') return new NextResponse(null, { status: 403 });
    return NextResponse.redirect(localUrl('/dashboard/cart'), 303);
  }

  if (store === 'WHOLESALE' && isMobileAppUserAgent(request.headers.get('user-agent'))) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    let role: 'WHOLESALE' | 'WHOLESALE_PENDING' | 'RETAIL' | 'ADMIN' | 'SUPPORT' | null = null;
    if (token) {
      try {
        const session = await prisma.session.findUnique({
          where: { token },
          select: { expiresAt: true, user: { select: { role: true, isActive: true } } },
        });
        if (session && session.expiresAt.getTime() >= Date.now() && session.user.isActive) {
          role = session.user.role;
        }
      } catch (error) {
        console.error('[native-app:session]', error);
      }
    }
    const destination = mobileAppRedirect(pathname, role);
    if (destination) return NextResponse.redirect(localUrl(destination));
  }

  // Deliberately public Hesabfa test receiver/page. It must accept server-to-
  // server POSTs without an admin session; see app/admin/hook/route.ts.
  if (pathname === '/admin/hook') return NextResponse.next();

  if (!pathname.startsWith('/admin') && !pathname.startsWith('/api')) {
    const source = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
    try {
      const redirect = await prisma.seoRedirect.findUnique({ where: { source }, select: { destination: true, statusCode: true } });
      if (redirect && redirect.destination !== source) {
        return NextResponse.redirect(localUrl(redirect.destination), redirect.statusCode === 302 ? 302 : 301);
      }
    } catch (error) {
      console.error('[seo-redirect]', error);
    }
  }

  // A streamed notFound() can otherwise return HTTP 200 for a missing detail page.
  const detail = pathname.match(/^\/(products|blog)\/([^/]+)\/?$/);
  if (detail && ['GET', 'HEAD'].includes(request.method) && !request.headers.has('rsc')) {
    let key = '';
    try { key = decodeURIComponent(detail[2]); } catch { /* malformed URL */ }
    const match = key && (detail[1] === 'products'
      ? await prisma.product.findFirst({ where: { id: key, isActive: true }, select: { id: true } })
      : await prisma.post.findFirst({ where: { slug: key, isPublished: true }, select: { id: true } }));
    if (!match) {
      // A rewrite to request.url can send HTTPS to the HTTP-only upstream behind Caddy.
      const name = stores[store].name;
      const html = `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="robots" content="noindex"><title>صفحه پیدا نشد | ${name}</title>
        <style>body{font:1rem/2 Tahoma,sans-serif;text-align:center;margin:15vh auto;padding:1rem;color:#203043}a{color:#075ca4;margin:0 1rem}</style>
        </head><body><main><h1>صفحه پیدا نشد</h1><p>این صفحه در ${name} در دسترس نیست.</p>
        <a href="/">صفحه اصلی</a><a href="/products">مشاهده محصولات</a></main></body></html>`;
      return new NextResponse(request.method === 'HEAD' ? null : html, {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
      });
    }
  }

  if (pathname === ADMIN_LOGIN_PATH) {
    // Do NOT bounce to /admin based on cookie presence alone. A revoked or
    // deactivated admin still has the cookie; the login page validates the
    // session in the DB and clears a stale cookie. Optimistic redirects here
    // caused a /admin ↔ /admin/login refresh loop.
    return NextResponse.next();
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const hasAdminSession = Boolean(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
    if (hasAdminSession) return NextResponse.next();

    const loginUrl = localUrl(ADMIN_LOGIN_PATH);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Do NOT bounce cookie-holders away from /login|/signup. After an admin
  // deactivates a user, DB sessions are deleted but the httpOnly cookie
  // remains; pages then redirect to /login while this gate sent them back to
  // /dashboard — an infinite refresh loop. The login page validates the
  // session server-side and clears a stale cookie when needed.
  // Mid-signup visitors only have VERIFIED_PHONE_COOKIE, not SESSION_COOKIE.
  if (AUTH_PAGES.includes(pathname)) {
    return NextResponse.next();
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  if (!isProtected) return NextResponse.next();

  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (hasSession) return NextResponse.next();

  // Send to login and come back to the originally requested page afterwards.
  const loginUrl = localUrl('/login');
  loginUrl.searchParams.set('redirect', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/checkout/:path*',
    '/wishlist',
    '/admin/:path*',
    '/login',
    '/signup',
    // The image optimizer reads these public assets internally without a storefront Host.
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|storage/|icons/|fonts/|tempt/|logo[.]png$|tranrse-car[.]png$).*)',
  ],
};
