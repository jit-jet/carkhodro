import { connection } from 'next/server';
import { getCategoriesAdmin } from '@/actions/categories';
import { getPartsBrandsAdmin, getCarModelsAdmin } from '@/actions/brands';
import { PageHeader } from '@/src/components/admin/AdminUI';
import RetailPricing from '@/src/components/admin/RetailPricing';
import { defaultRetailMarkup } from '@/src/lib/retail-pricing';

export const metadata = { title: 'اختلاف قیمت تک و عمده | پنل مدیریت' };

export default async function RetailPricingPage() {
  await connection();
  const [initial, categories, brands, cars] = await Promise.all([
    defaultRetailMarkup(), getCategoriesAdmin(), getPartsBrandsAdmin(), getCarModelsAdmin(),
  ]);
  return <>
    <PageHeader title="اختلاف قیمت تک و عمده" description="قیمت تک از افزودن این درصد به قیمت عمده به دست می‌آید. تخفیف تک‌فروشی و گرد کردن قیمت طبق روال فروشگاه اعمال می‌شوند." />
    <RetailPricing initial={initial} options={{
      category: categories.map(({ id, name }) => ({ id, name })),
      brand: brands.map(({ id, name }) => ({ id, name })),
      car: cars.map(({ id, name, brandName }) => ({ id, name: brandName + ' • ' + name })),
    }} />
  </>;
}
