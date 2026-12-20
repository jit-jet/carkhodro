import { requestStore } from './request-store';
import { storeLogo, stores, type Store } from './storefront';
import { prisma } from '@/src/lib/prisma';

export const STATIC_DEFAULT_IMAGE = '/logo.png';

/** Current admin-managed site logo, used when catalog records have no image. */
export async function getDefaultImageUrl(store?: Store): Promise<string> {
  const current = store ?? await requestStore();
  const settings = await prisma.siteSetting.findUnique({
    where: { id: stores[current].id },
    select: { logoUrl: true },
  });

  return storeLogo(current, settings?.logoUrl);
}
