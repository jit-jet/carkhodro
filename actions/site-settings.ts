/**
 * Site settings read Server Actions — storefront consumption.
 * Mutations live in `actions/admin-settings.ts` and
 * `actions/admin-social-links.ts` so Client Components can import writes
 * without pulling `use cache` into the browser bundle.
 */

import { requestStore } from '@/src/lib/request-store';
import { stores, storeLogo, brandText, type Store } from '@/src/lib/storefront';
import { cacheLife, cacheTag } from 'next/cache';
import { prisma } from '@/src/lib/prisma';
import {
  toPublicSiteSettingsVM,
  toSocialLinkVM,
  toAdminSocialLinkVM,
  type PublicSiteSettingsVM,
  type SocialLinkVM,
  type AdminSocialLinkVM,
} from '@/src/lib/serializers';
import { safeQuery } from '@/src/lib/result';
import { tags } from '@/actions/cache-tags';

const EMPTY_SETTINGS: PublicSiteSettingsVM = toPublicSiteSettingsVM(null);

export async function getPublicSiteSettings(): Promise<PublicSiteSettingsVM> {
  return readStoreSettings(await requestStore());
}

async function readStoreSettings(store: Store): Promise<PublicSiteSettingsVM> {
  'use cache';
  cacheLife('days');
  cacheTag(tags.siteSettings);

  const settings = await safeQuery('getPublicSiteSettings', async () => {
    const row = await prisma.siteSetting.findUnique({ where: { id: stores[store].id } });
    return toPublicSiteSettingsVM(row);
  }, EMPTY_SETTINGS);
  const name = settings.siteName.trim() || stores[store].name;
  const siteName = brandText(name, stores[store].name);
  return {
    ...settings,
    siteName,
    logoUrl: storeLogo(store, settings.logoUrl),
    metaTitle: brandText(settings.metaTitle || 'کارخودرو | فروشگاه قطعات یدکی خودرو', siteName),
    metaDescription: brandText(settings.metaDescription || (store === 'RETAIL'
      ? 'در اردینگ پارت قطعات یدکی خودرو را بر اساس مدل خودرو، برند و کد کالا پیدا کنید، قیمت تک‌فروشی را ببینید و سفارش خود را ثبت کنید.'
      : 'در کارخودرو فهرست قطعات یدکی خودرو، مشخصات، موجودی و قیمت عمده را بررسی کنید و برای خرید همکاری سفارش دهید.'), siteName),
    copyrightText: brandText(settings.copyrightText || '© کارخودرو — تمامی حقوق محفوظ است.', siteName),
    aboutText: brandText(settings.aboutText, siteName),
    headerPromo1: brandText(settings.headerPromo1, siteName),
    headerPromo2: brandText(settings.headerPromo2, siteName),
  };
}

export async function getSocialLinks(): Promise<SocialLinkVM[]> {
  'use cache';
  cacheLife('days');
  cacheTag(tags.socialLinks);

  return safeQuery('getSocialLinks', async () => {
    const rows = await prisma.socialLink.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(toSocialLinkVM);
  }, []);
}

export async function getAllSocialLinks(): Promise<AdminSocialLinkVM[]> {
  'use cache';
  cacheLife('days');
  cacheTag(tags.socialLinks);

  return safeQuery('getAllSocialLinks', async () => {
    const rows = await prisma.socialLink.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    return rows.map(toAdminSocialLinkVM);
  }, []);
}
