import { requestStore } from './request-store';
import { stores, type Store } from './storefront';
import { prisma } from '@/src/lib/prisma';

export const STATIC_DEFAULT_IMAGE = '/logo.png';

/** Current admin-managed site logo, used when catalog records have no image. */
export async function getDefaultImageUrl(store?: Store): Promise<string> {
  const settings = await prisma.siteSetting.findUnique({
    where: { id: stores[store ?? await requestStore()].id },
    select: { logoUrl: true },
  });

  return settings?.logoUrl?.trim() || STATIC_DEFAULT_IMAGE;
}
