import { headers } from 'next/headers';
import { catalogueRole, storeForHost, storeOrigin } from './storefront';
import type { UserRole } from '@/generated/prisma_client';

export async function requestStore() {
  const store = storeForHost((await headers()).get('host'));
  if (!store) throw new Error('Unsupported storefront');
  return store;
}

export async function viewerPricing(role?: UserRole | null) {
  return catalogueRole(await requestStore(), role);
}

export async function requestSiteUrl() {
  const origin = storeOrigin(await requestStore());
  return (path: string) => new URL(path, origin).href;
}
