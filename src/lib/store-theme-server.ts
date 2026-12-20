import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { prisma } from './prisma';
import { stores, type Store } from './storefront';
import { defaults, initial, valid, type State } from './store-theme';

export const themeTag = (store: Store) => 'store-theme:' + store;
export async function readTheme(store: Store) {
  const row = await prisma.storeTheme.findUnique({
    where: { storeId: stores[store].id },
  });
  const state = row ? (row.state as unknown as State) : initial(store);
  if (
    !valid(state.live) ||
    (state.draft && !valid(state.draft)) ||
    !state.history.every((x) => valid(x.palette)) ||
    !state.saved.every((x) => valid(x.palette))
  ) {
    throw new Error('Invalid theme data');
  }
  return { state, revision: row?.revision ?? 0 };
}
export async function publishedTheme(store: Store) {
  'use cache';
  cacheLife('hours');
  cacheTag(themeTag(store));
  return (await readTheme(store)).state.live;
}
export async function publicTheme(store: Store) {
  try {
    return await publishedTheme(store);
  } catch (error) {
    console.error('[store-theme]', error);
    return defaults[store];
  }
}
