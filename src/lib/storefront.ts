import type { UserRole } from '@/generated/prisma_client';

export const stores = {
  WHOLESALE: { id: 1, host: 'carkhodro.com', name: 'کارخودرو', logo: '/logo.png' },
  RETAIL: { id: 2, host: 'ordingpart.ir', name: 'اردینگ پارت', logo: '/icons/ordingpart.svg' },
} as const;

export type Store = keyof typeof stores;

export function storeForHost(host: string | null): Store | null {
  const name = host?.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  if (name === stores.RETAIL.host || name === 'retail.localhost') return 'RETAIL';
  if (name === stores.WHOLESALE.host || name === 'localhost' || name === '127.0.0.1' ||
      name === '[::1]' || name === 'wholesale.localhost') return 'WHOLESALE';
  return null;
}

export function storeOrigin(store: Store, host?: string | null) {
  const local = host?.match(/^(?:(?:retail|wholesale)\.)?localhost(:\d+)?$/i);
  if (local) return 'http://' + store.toLowerCase() + '.localhost' + (local[1] ?? '');
  return 'https://' + stores[store].host;
}

export function accountStore(role: UserRole): Store {
  return role === 'WHOLESALE' || role === 'WHOLESALE_PENDING' ? 'WHOLESALE' : 'RETAIL';
}

export function catalogueRole(store: Store, role?: UserRole | null) {
  if (store === 'RETAIL') return 'RETAIL';
  return role && accountStore(role) === store ? 'WHOLESALE' : 'WHOLESALE_GUEST';
}

export function storeLogo(store: Store, url?: string | null) {
  const logo = url?.trim();
  return !logo || logo === '/logo.png' ? stores[store].logo : logo;
}

export function brandText(text: string, name: string) {
  return text.replace(/(?:هم[\s‌]*)?کار[\s‌]*خودرو|اردینگ[\s‌]*پارت/g, () => name);
}
