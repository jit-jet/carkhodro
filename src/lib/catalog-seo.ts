import { parsePage } from './product-browse';
import { plainText } from './seo';
import { brandText, type Store } from './storefront';

type Params = Record<string, string | string[] | undefined>;

export function catalogPolicy(params: Params) {
  const page = parsePage(params.page);
  const filters = ['brand', 'category', 'car', 'carBrand'].filter(key => params[key] !== undefined);
  const key = filters[0];
  const value = params[key];
  const single = filters.length === 1 && typeof value === 'string' && value.trim() !== '';
  const query = new URLSearchParams();
  if (single) query.set(key, value);
  if (page > 1) query.set('page', String(page));
  const excluded = (filters.length > 0 && !single) || params.q !== undefined ||
    params.sort !== undefined || params.offer !== undefined ||
    (params.page !== undefined && String(page) !== params.page);
  return { page, excluded, filtered: filters.length > 0, path: '/products' + (query.size ? '?' + query : '') };
}

export function productSeo(p: {
  name: string; sku: string; metaTitle: string | null; metaDescription: string | null;
  description: string | null; category: { name: string };
}, store: Store, site: string) {
  const wholesale = store === 'WHOLESALE';
  const channel = wholesale ? 'خرید عمده' : 'خرید';
  const title = p.metaTitle?.trim() || [channel, p.name, 'کد', p.sku].join(' ');
  const fallback = [channel, p.name, 'با کد', p.sku, 'از دسته', p.category.name, 'در', site + '؛',
    wholesale ? 'مشخصات قطعه، موجودی و قیمت همکاری را بررسی کنید.' : 'مشخصات قطعه، موجودی و قیمت تک‌فروشی را بررسی کنید.'].join(' ');
  const description = p.metaDescription?.trim() || plainText(p.description) || fallback;
  return { title: brandText(title, site), description: brandText(description, site) };
}
