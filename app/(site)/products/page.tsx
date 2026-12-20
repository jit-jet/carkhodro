import { brandText } from '@/src/lib/storefront';
import { getPublicSiteSettings } from '@/actions/site-settings';
import { requestSiteUrl } from '@/src/lib/request-store';
import { catalogPolicy } from '@/src/lib/catalog-seo';
import { cache, Suspense } from 'react';
import Link from 'next/link';
import ProductsBrowser from '@/src/components/plp/ProductsBrowser';
import { getProductFilters } from '@/actions/products';
import { getProductBrowsePage } from '@/actions/product-browser';
import { productBrowseInputFromParams, productBrowseKey } from '@/src/lib/product-browse';
import type { Metadata } from 'next';
import { prisma } from '@/src/lib/prisma';

import JsonLd from '@/src/components/seo/JsonLd';
import { buildStaticPageMetadata } from '@/src/lib/static-page-metadata';

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const loadListing = cache(async (searchParams: Props['searchParams']) => {
  const params = await searchParams;
  const browseInput = productBrowseInputFromParams(params);
  const policy = catalogPolicy(params);
  const [entity, initialPage] = await Promise.all([
    taxonomySeo(params), getProductBrowsePage(browseInput),
  ]);
  return { entity, initialPage, policy, browseInput };
});

async function taxonomySeo(params: Awaited<Props['searchParams']>) {
  if (typeof params.category === 'string') return prisma.category.findFirst({ where: { key: params.category, isActive: true } });
  if (typeof params.brand === 'string') return prisma.partsBrand.findFirst({ where: { slug: params.brand, isActive: true } });
  if (typeof params.car === 'string') return prisma.carModel.findFirst({ where: { name: params.car, isActive: true, carBrand: { isActive: true } } });
  return null;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { entity, initialPage, policy } = await loadListing(searchParams);
  const siteUrl = await requestSiteUrl();
  const { siteName, robotsFollow } = await getPublicSiteSettings();
  const excluded = policy.excluded || (policy.filtered && !entity) || !initialPage.items.length;
  const base = await buildStaticPageMetadata('/products', {
    title: 'محصولات | کارخودرو',
    description: 'فهرست قطعات یدکی خودرو در فروشگاه کارخودرو را با فیلتر برند، دسته‌بندی و مدل خودرو بررسی کنید و مشخصات و قیمت قطعات را مقایسه کنید.',
  });
  const page = policy.page > 1 ? ' | صفحه ' + policy.page.toLocaleString('fa-IR') : '';
  const canonical = siteUrl(policy.path);
  // Imported brands can have their bare name copied into both SEO fields.
  const repeatedBrand = !!entity && 'slug' in entity && entity.metaTitle?.trim() === entity.metaDescription?.trim()
    && (entity.metaTitle?.trim().length ?? 0) < 40;
  const custom = (value?: string | null) => {
    const text = value?.trim();
    return text && !repeatedBrand && text.toLowerCase() !== entity?.name.trim().toLowerCase() ? text : undefined;
  };
  const label = entity ? brandText(custom(entity.metaTitle) || 'قطعات ' + entity.name, siteName) + ' | ' + siteName : (base.title as { absolute: string }).absolute;
  const title = label + page;
  const description = (entity ? brandText(custom(entity.metaDescription) || 'مشخصات، قیمت و موجودی قطعات ' + entity.name + ' در ' + siteName + ' را بررسی کنید و با مقایسه کد کالا و مدل خودرو قطعه مناسب را پیدا کنید.', siteName) : base.description || '') + page;
  return {
    ...base, title: { absolute: title }, description,
    ...(excluded ? { robots: { index: false, follow: robotsFollow } } : {}),
    alternates: { canonical }, openGraph: { ...base.openGraph, title, description, url: canonical },
  };
}

export default async function ProductsPage({ searchParams }: Props) {
  const filters = await getProductFilters();

  return (
    <div className="bg-silver-light min-h-screen">
      {/* Breadcrumb */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <nav className="flex items-center gap-2 text-sm text-gray-500" aria-label="breadcrumb">
            <Link href="/" className="hover:text-accent transition-colors">خانه</Link>
            <span className="text-gray-300">/</span>
            <span className="text-charcoal font-medium">قطعات خودرو</span>
          </nav>
        </div>
      </div>

      {/* Static shell renders immediately; the URL-driven browser streams in via
          Suspense. The fallback must be static (no `useSearchParams`), so it is a
          skeleton rather than <ProductsBrowser>, which reads request-time data. */}
      <Suspense fallback={<ProductsBrowserSkeleton />}>
        <FilteredBrowser filters={filters} searchParams={searchParams} />
      </Suspense>


    </div>
  );
}

type Filters = {
  brands: { slug: string; name: string }[];
  carBrands: { slug: string; name: string }[];
  carTypes: string[];
  categories: { key: string; label: string }[];
};

async function FilteredBrowser({
  filters,
  searchParams,
}: {
  filters: Filters;
  searchParams: Props['searchParams'];
}) {
  const siteUrl = await requestSiteUrl();
  const { entity, initialPage, browseInput } = await loadListing(searchParams);
  return (
    <>
      {entity && <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl('/') }, { '@type': 'ListItem', position: 2, name: 'محصولات', item: siteUrl('/products') }, { '@type': 'ListItem', position: 3, name: entity.name }] }} />}
      <ProductsBrowser
        key={productBrowseKey(browseInput)}
        heading={entity ? 'قطعات ' + entity.name : 'لیست محصولات'}
        initialPage={initialPage}
        browseInput={browseInput}
        allBrands={filters.brands}
        allCarBrands={filters.carBrands}
        allCarTypes={filters.carTypes}
        allCategories={filters.categories}
      />
    </>
  );
}

/**
 * Static placeholder shown while the URL-driven <ProductsBrowser> streams in.
 * Must not read request-time data (e.g. `useSearchParams`) so it can be part of
 * the prerendered shell under Cache Components.
 */
function ProductsBrowserSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <div aria-hidden="true" className="h-8 w-40 bg-gray-100 rounded" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
        <div className="hidden lg:block h-96 rounded-2xl border border-gray-100 bg-white shadow-sm animate-pulse" />
        <div className="min-w-0">
          <div className="h-14 mb-4 rounded-2xl border border-gray-100 bg-white shadow-sm animate-pulse" />
          <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 lg:gap-3 xl:grid-cols-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-72 rounded-2xl border border-gray-100 bg-white shadow-sm animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
