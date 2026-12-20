import Link from 'next/link';
import { stores, type Store } from '@/src/lib/storefront';

export type StorePageProps = { searchParams: Promise<{ store?: string }> };

export async function selectedStore({ searchParams }: StorePageProps): Promise<Store> {
  return (await searchParams).store === 'RETAIL' ? 'RETAIL' : 'WHOLESALE';
}

export default function StoreTabs({ store }: { store: Store }) {
  return (
    <nav className="flex flex-wrap gap-3 mb-5" aria-label="انتخاب دامنه">
      {(Object.keys(stores) as Store[]).map(key => (
        <Link key={key} href={'?store=' + key}
          aria-current={key === store ? 'page' : undefined}
          className={'rounded-xl border px-5 py-3 text-sm ' + (key === store ? 'bg-charcoal text-white' : 'bg-white')}>
          {stores[key].name} ({key === 'WHOLESALE' ? 'عمده‌فروشی' : 'تک‌فروشی'}) · <bdi>{stores[key].host}</bdi>
        </Link>
      ))}
    </nav>
  );
}
