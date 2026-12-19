'use server';

import { getPublicSiteSettings } from './site-settings';
import { requestStore } from '@/src/lib/request-store';
import { primaryContactPhone } from '@/src/lib/site-settings-display';

export async function getShopContactPhone(): Promise<string> {
  return primaryContactPhone(await getPublicSiteSettings(), await requestStore());
}
