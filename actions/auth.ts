'use server';

/**
 * Authentication Server Actions — phone + SMS OTP.
 * ────────────────────────────────────────────────
 * This is the real backend that replaces the old mock in `src/lib/authApi.ts`
 * and `src/data/mockUsers.ts`. File-level `'use server'`, so the auth UI (client
 * components) can import these directly. Everything is per-request / dynamic and
 * never cached.
 *
 * Flow:
 *   1. requestOtp(phone)        → generate code, hash + store in `otp_sessions`,
 *                                 deliver via IranPayamak (or console + `devCode`
 *                                 when SMS_API_KEY is "console").
 *   2. verifyOtp(phone, code)   → check hash/expiry/attempts. On success:
 *                                   • existing user → create session + merge cart
 *                                   • new user      → issue a signed `verified_phone`
 *                                                     cookie so signup can trust it.
 *   3. registerUser(profile)    → only if `verified_phone` matches; create the
 *                                 User + default Address, session, merge cart.
 *   4. logout()                 → revoke session.
 *
 * Security: OTP codes are HMAC-hashed (never stored in clear), expire after 2
 * minutes, are single-use, rate-limited on send (60s cooldown) and capped at 5
 * wrong guesses before the code is burned.
 */

import { issueTransfer } from '@/src/lib/login-transfer';
import { requestStore } from '@/src/lib/request-store';
import { cookies, headers } from 'next/headers';
import { prisma } from '@/src/lib/prisma';
import { ok, fail, runMutation, type ActionResult } from '@/src/lib/result';
import { createSession, destroySession } from '@/src/lib/session';
import {
  generateOtpCode,
  hashOtpCode,
  verifyOtpCode,
  OTP_TTL_MS,
  OTP_MAX_VERIFY_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
} from '@/src/lib/otp';
import { signToken, verifyToken } from '@/src/lib/auth-tokens';
import { mergeGuestCartIntoUser } from '@/src/lib/guest-cart';
import { resolveLocation } from '@/src/lib/resolve-location';
import { sendOtpSms } from '@/src/lib/sms-gateway';
import {
  APP_PARTNER_ONLY_MESSAGE,
  APP_PARTNER_PENDING_MESSAGE,
  isMobileAppUserAgent,
} from '@/src/lib/native-app';
import { queuePartnerRegistrationNotification } from '@/src/lib/partner-notification';

const PHONE_RE = /^09\d{9}$/;
const VERIFIED_PHONE_COOKIE = 'verified_phone';
const VERIFIED_PHONE_TTL_MS = 15 * 60 * 1000; // window to finish the signup form

// ── Result payload types (mirror the old authApi shapes the UI expects) ──────

export interface RequestOtpData {
  /**
   * Console / testing only: plain OTP when SMS_API_KEY is "console" (or unset).
   * The login UI shows this via `alert` instead of a real SMS.
   */
  devCode?: string;
}

export interface VerifyOtpData {
  /** true → phone already has an account (logged in now); false → go to signup. */
  userExists: boolean;
  transfer?: { action: string; code: string };
}

export interface RegisterInput {
  phoneNumber: string;
  firstName: string;
  lastName: string;
  provinceId: number | null;
  cityId: number | null;
  address: string;
  postalCode: string;
}

// ── 1. Request OTP ───────────────────────────────────────────────────────────

const ACCOUNT_DEACTIVATED_MESSAGE =
  'حساب کاربری شما غیرفعال شده است. لطفاً با ادمین در ارتباط باشید.';
async function isMobileAppRequest(): Promise<boolean> {
  return isMobileAppUserAgent((await headers()).get('user-agent'));
}

export async function requestOtp(
  phoneNumber: string,
): Promise<ActionResult<RequestOtpData>> {
  return runMutation('requestOtp', async () => {
    const phone = phoneNumber.trim();
    if (!PHONE_RE.test(phone)) {
      return fail('شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹).');
    }

    const existingUser = await prisma.user.findUnique({
      where: { phoneNumber: phone },
      select: { isActive: true, role: true },
    });
    if (existingUser && !existingUser.isActive) {
      return fail(ACCOUNT_DEACTIVATED_MESSAGE);
    }
    if (existingUser && existingUser.role !== 'WHOLESALE' && await isMobileAppRequest()) {
      return fail(existingUser.role === 'WHOLESALE_PENDING'
        ? APP_PARTNER_PENDING_MESSAGE
        : APP_PARTNER_ONLY_MESSAGE);
    }

    // Rate-limit: block a resend that arrives inside the cooldown window.
    const existing = await prisma.otpSession.findUnique({ where: { phoneNumber: phone } });
    if (
      existing &&
      Date.now() - existing.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS
    ) {
      const wait = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (Date.now() - existing.createdAt.getTime())) / 1000,
      );
      return fail(`لطفاً ${wait} ثانیه دیگر دوباره تلاش کنید.`);
    }

    const code = generateOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    // One active OTP per number. `attempts` here counts *verify* tries; reset to
    // 0 on each new send. `createdAt` is set to now to track the last send time.
    await prisma.otpSession.upsert({
      where: { phoneNumber: phone },
      create: { phoneNumber: phone, codeHash: hashOtpCode(code), expiresAt, attempts: 0 },
      update: {
        codeHash: hashOtpCode(code),
        expiresAt,
        attempts: 0,
        createdAt: new Date(),
      },
    });

    const delivered = await sendOtpSms(phone, code);
    if (!delivered.ok) return fail(delivered.error);

    return ok<RequestOtpData>({
      ...(delivered.consoleMode ? { devCode: code } : {}),
    });
  });
}

// ── 2. Verify OTP ────────────────────────────────────────────────────────────

export async function verifyOtp(
  phoneNumber: string,
  code: string,
): Promise<ActionResult<VerifyOtpData>> {
  return runMutation('verifyOtp', async () => {
    const phone = phoneNumber.trim();
    if (!PHONE_RE.test(phone)) return fail('شماره موبایل معتبر نیست.');

    const session = await prisma.otpSession.findUnique({ where: { phoneNumber: phone } });
    if (!session) return fail('کدی برای این شماره ثبت نشده است. ابتدا کد تأیید بگیرید.');

    if (session.expiresAt.getTime() < Date.now()) {
      await prisma.otpSession.delete({ where: { phoneNumber: phone } });
      return fail('کد منقضی شده است. لطفاً کد جدید درخواست کنید.');
    }

    if (session.attempts >= OTP_MAX_VERIFY_ATTEMPTS) {
      await prisma.otpSession.delete({ where: { phoneNumber: phone } });
      return fail('تعداد تلاش‌های مجاز به پایان رسید. کد جدید بگیرید.');
    }

    if (!verifyOtpCode(code, session.codeHash)) {
      await prisma.otpSession.update({
        where: { phoneNumber: phone },
        data: { attempts: { increment: 1 } },
      });
      return fail('کد وارد شده اشتباه است.');
    }

    // Correct code → consume it (single-use).
    await prisma.otpSession.delete({ where: { phoneNumber: phone } });

    const user = await prisma.user.findUnique({ where: { phoneNumber: phone } });

    if (user) {
      if (!user.isActive) {
        return fail(ACCOUNT_DEACTIVATED_MESSAGE);
      }
      if (user.role !== 'WHOLESALE' && await isMobileAppRequest()) {
        return fail(user.role === 'WHOLESALE_PENDING'
          ? APP_PARTNER_PENDING_MESSAGE
          : APP_PARTNER_ONLY_MESSAGE);
      }
      // Existing account → log in immediately and absorb any guest cart.
      if (!user.isVerified) {
        await prisma.user.update({ where: { id: user.id }, data: { isVerified: true } });
      }
      const transfer = await issueTransfer(user);
      if (transfer) return ok<VerifyOtpData>({ userExists: true, transfer });
      await createSession(user.id);
      await mergeGuestCartIntoUser(user.id);
      return ok<VerifyOtpData>({ userExists: true });
    }

    // New number → hand the browser a signed proof so signup can trust it.
    (await cookies()).set(
      VERIFIED_PHONE_COOKIE,
      signToken(phone, VERIFIED_PHONE_TTL_MS),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: VERIFIED_PHONE_TTL_MS / 1000,
        path: '/',
      },
    );
    return ok<VerifyOtpData>({ userExists: false });
  });
}

// ── 3. Register (new user finishes their profile) ────────────────────────────

export async function registerUser(
  input: RegisterInput,
): Promise<ActionResult<{ id: string; pendingApproval?: true; transfer?: VerifyOtpData['transfer'] }>> {
  return runMutation('registerUser', async () => {
    const mobileApp = await isMobileAppRequest();
    const registerAsPartner = await requestStore() === 'WHOLESALE';
    const phone = input.phoneNumber.trim();

    // The phone must have been OTP-verified within the last 15 minutes.
    const verifiedPhone = verifyToken((await cookies()).get(VERIFIED_PHONE_COOKIE)?.value);
    if (!verifiedPhone || verifiedPhone !== phone) {
      return fail('شماره تأیید نشده است. لطفاً دوباره وارد شوید.');
    }

    // Server-side validation (mirrors the client form).
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const street = input.address.trim();
    const postalCode = input.postalCode.trim();
    if (!firstName) return fail('نام الزامی است.');
    if (!lastName) return fail('نام خانوادگی الزامی است.');
    if (!input.provinceId) return fail('استان الزامی است.');
    if (!input.cityId) return fail('شهر الزامی است.');
    if (!street) return fail('آدرس الزامی است.');
    if (!/^\d{10}$/.test(postalCode)) return fail('کد پستی باید دقیقاً ۱۰ رقم باشد.');

    // Idempotency: if the account already exists, just sign them in.
    const existing = await prisma.user.findUnique({ where: { phoneNumber: phone } });
    if (existing) {
      if (!existing.isActive) {
        return fail(ACCOUNT_DEACTIVATED_MESSAGE);
      }
      if (mobileApp && existing.role !== 'WHOLESALE') {
        if (existing.role !== 'WHOLESALE_PENDING') return fail(APP_PARTNER_ONLY_MESSAGE);
        (await cookies()).delete(VERIFIED_PHONE_COOKIE);
        return ok({ id: existing.id, pendingApproval: true as const });
      }
      const transfer = await issueTransfer(existing);
      if (transfer) {
        (await cookies()).delete(VERIFIED_PHONE_COOKIE);
        return ok({ id: existing.id, transfer });
      }
      await createSession(existing.id);
      (await cookies()).delete(VERIFIED_PHONE_COOKIE);
      await mergeGuestCartIntoUser(existing.id);
      return ok({ id: existing.id });
    }

    const resolved = await resolveLocation(input.provinceId, input.cityId);
    if (!resolved.ok) return fail(resolved.error);
    const city = resolved.city;

    // Create the user + their default delivery address atomically.
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { phoneNumber: phone, firstName, lastName, isVerified: true,
          role: registerAsPartner ? 'WHOLESALE_PENDING' : 'RETAIL' },
        select: { id: true },
      });
      await tx.address.create({
        data: {
          userId: created.id,
          cityId: city.id,
          street,
          postalCode,
          isDefault: true,
        },
      });
      return created;
    });

    if (registerAsPartner) queuePartnerRegistrationNotification(user.id);
    if (mobileApp && registerAsPartner) {
      (await cookies()).delete(VERIFIED_PHONE_COOKIE);
      return ok({ id: user.id, pendingApproval: true as const });
    }
    await createSession(user.id);
    (await cookies()).delete(VERIFIED_PHONE_COOKIE);
    await mergeGuestCartIntoUser(user.id);
    // Retail registrations are not synced to Hesabfa — contacts are created
    // only when an admin promotes the user to WHOLESALE (همکار), or lazily
    // when a paid invoice needs a contact code.

    return ok({ id: user.id });
  });
}

// ── 4. Logout ────────────────────────────────────────────────────────────────

export async function logout(): Promise<ActionResult> {
  return runMutation('logout', async () => {
    await destroySession();
    return ok(undefined);
  });
}
