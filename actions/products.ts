/**
 * Product Server Actions — reads only.
 *
 * Reads use the `use cache` directive (Cache Components) with a `hours` profile
 * — product/price/stock data refreshes a few times a day but is otherwise served
 * from the prerendered shell. Each read is tagged so mutations can invalidate
 * precisely.
 *
 * Mutations live in `actions/admin-products.ts` instead: a file mixing
 * `use cache` reads with `use server` writes cannot be imported from a Client
 * Component (Next bundles the whole module, including the cache/`pg` machinery,
 * for the browser). Admin Client Components import mutations from there; this
 * file stays Server-Component-only, as it always was for the storefront.
 */

import { cacheLife, cacheTag } from 'next/cache';
import { prisma } from '@/src/lib/prisma';
import {
  productInclude,
  toProductVM,
  toPDPProductVM,
  applyRoleToProduct,
  applyRoleToProducts,
  type ProductVM,
  type PDPProductVM,
} from '@/src/lib/serializers';
import { getCurrentUser } from '@/src/lib/session';
import { safeQuery } from '@/src/lib/result';
import { tags } from '@/actions/cache-tags';
import { requestStore, viewerPricing } from '@/src/lib/request-store';
import type { Store } from '@/src/lib/storefront';
import { getDefaultImageUrl } from '@/src/lib/default-image';
import { buildAdminProductWhere } from '@/src/lib/admin-product-where';
import {
  computeRetailPrice,
  computeRetailFinal,
} from '@/src/lib/pricing';

/** Re-resolve cached product VMs for the current viewer's role. */
export async function withViewerPricing(products: ProductVM[]): Promise<ProductVM[]> {
  const user = await getCurrentUser();
  return applyRoleToProducts(products, await viewerPricing(user?.role));
}

export async function withViewerProduct(
  product: PDPProductVM | null,
): Promise<PDPProductVM | null> {
  if (!product) return null;
  const user = await getCurrentUser();
  return applyRoleToProduct(product, await viewerPricing(user?.role)) as PDPProductVM;
}

/** All active products — consumed by the PLP, which filters/sorts client-side. */
export async function getProducts(): Promise<ProductVM[]> {
  return cachedProducts(await requestStore());
}

async function cachedProducts(store: Store) {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.products, tags.siteSettings);

  return safeQuery('getProducts', async () => {
    const [rows, fallbackImage] = await Promise.all([prisma.product.findMany({
      where: { isActive: true },
      include: productInclude,
      orderBy: { createdAt: 'desc' },
    }), getDefaultImageUrl(store)]);
    return rows.map((p) => toProductVM(p, null, fallbackImage));
  }, []);
}

/** Newest active, in-stock products for the "جدیدترین محصولات" home slider. */
export async function getNewArrivals(limit = 10): Promise<ProductVM[]> {
  return cachedNewArrivals(await requestStore(), limit);
}

async function cachedNewArrivals(store: Store, limit = 10) {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.products, tags.siteSettings);

  return safeQuery('getNewArrivals', async () => {
    const [rows, fallbackImage] = await Promise.all([prisma.product.findMany({
      where: { isActive: true, stock: { gt: 0 } },
      include: productInclude,
      orderBy: { createdAt: 'desc' },
      take: limit,
    }), getDefaultImageUrl(store)]);
    return rows.map((p) => toProductVM(p, null, fallbackImage));
  }, []);
}

/** Active, in-stock products currently on offer — "پیشنهادات شگفت‌انگیز" home slider. */
export async function getSpecialOffers(limit = 12): Promise<ProductVM[]> {
  return cachedSpecialOffers(await requestStore(), limit);
}

async function cachedSpecialOffers(store: Store, limit = 12) {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.products, tags.siteSettings);

  return safeQuery('getSpecialOffers', async () => {
    const [rows, fallbackImage] = await Promise.all([prisma.product.findMany({
      where: { isActive: true, isOffer: true, stock: { gt: 0 } },
      include: productInclude,
      orderBy: { saleCount: 'desc' },
      take: limit,
    }), getDefaultImageUrl(store)]);
    return rows.map((p) => toProductVM(p, null, fallbackImage));
  }, []);
}

/** Full PDP view-model (description, pack/carton, etc.) or null if not found. */
export async function getProductById(id: string): Promise<PDPProductVM | null> {
  return cachedProductById(await requestStore(), id);
}

async function cachedProductById(store: Store, id: string) {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.product(id), tags.products, tags.siteSettings);

  return safeQuery(`getProductById:${id}`, async () => {
    const [row, fallbackImage] = await Promise.all([prisma.product.findFirst({
      where: { id, isActive: true },
      include: productInclude,
    }), getDefaultImageUrl(store)]);
    return row ? toPDPProductVM(row, null, fallbackImage) : null;
  }, null);
}

/**
 * Related products: same category, excluding the product itself, then topped
 * up with best-sellers if the category is thin. Ordered by sales.
 */
export async function getRelatedProducts(
  productId: string,
  categoryId: number,
  limit = 4,
): Promise<ProductVM[]> {
  return cachedRelatedProducts(await requestStore(), productId, categoryId, limit);
}

async function cachedRelatedProducts(store: Store, productId: string, categoryId: number, limit: number) {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.products, tags.siteSettings);

  return safeQuery(`getRelatedProducts:${productId}`, async () => {
    const [rows, fallbackImage] = await Promise.all([prisma.product.findMany({
      where: { isActive: true, categoryId, id: { not: productId } },
      include: productInclude,
      orderBy: { saleCount: 'desc' },
      take: limit,
    }), getDefaultImageUrl(store)]);
    return rows.map((p) => toProductVM(p, null, fallbackImage));
  }, []);
}

/** All active product ids — used by `generateStaticParams` to prerender PDPs. */
export async function getAllProductIds(): Promise<string[]> {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.products);

  return safeQuery('getAllProductIds', async () => {
    const rows = await prisma.product.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }, []);
}

/** Distinct filter option lists for the PLP sidebar. */
export async function getProductFilters(): Promise<{
  brands: { slug: string; name: string }[];
  carBrands: { slug: string; name: string }[];
  carTypes: string[];
  categories: { key: string; label: string }[];
}> {
  'use cache';
  cacheLife('hours');
  cacheTag(tags.products, tags.categories, tags.partsBrands, tags.carBrands, tags.carModels);

  return safeQuery(
    'getProductFilters',
    async () => {
      const [partsBrands, carBrands, categories, models] = await Promise.all([
        prisma.partsBrand.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
        }),
        prisma.carBrand.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
        }),
        prisma.category.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        }),
        prisma.carModel.findMany({
          where: { isActive: true, carBrand: { isActive: true } },
          orderBy: { name: 'asc' },
        }),
      ]);
      return {
        brands: partsBrands.map((b) => ({ slug: b.slug, name: b.name })),
        carBrands: carBrands.map((b) => ({ slug: b.slug, name: b.name })),
        carTypes: [...new Set(models.map((m) => m.name))],
        categories: categories.map((c) => ({ key: c.key, label: c.name })),
      };
    },
    { brands: [], carBrands: [], carTypes: [], categories: [] },
  );
}

// ── Admin panel: listing ─────────────────────────────────────────────────────
// Deliberately uncached (no `use cache`) — the admin table must always show
// fresh data (including inactive products) right after a mutation. Reads only —
// mutations (create/update/delete/bulk assign/upload) live in
// `actions/admin-products.ts` so this file stays safe to import from Server
// Components without dragging Prisma/`pg` into any client bundle.

export type AdminProductSortBy =
  | 'name'
  | 'category'
  | 'partsBrand'
  | 'wholesalePrice'
  | 'retailPrice'
  | 'stock'
  | 'isActive'
  | 'isOffer'
  | 'createdAt';

export type AdminProductSortDir = 'asc' | 'desc';

export interface AdminProductListItemVM {
  id: string;
  sku: string;
  name: string;
  categoryId: number;
  categoryName: string;
  partsBrandId: number;
  /** Parts brand name — shown as “نوع برند”. */
  partsBrandName: string;
  /** Compatible car model ids. */
  carModelIds: number[];
  /** Joined compatible car model names — “مدل خودرو”. */
  carType: string;
  wholesalePrice: number;
  cashDiscountPct: number;
  retailPriceDiffPct: number;
  retailDiscountPct: number;
  retailPrice: number; // computed list price
  retailFinal: number; // computed after retail discount
  stock: number;
  isActive: boolean;
  isOffer: boolean;
  callForPriceRetail: boolean;
  callForPriceWholesale: boolean;
  mainImage: string | null;
}

export interface AdminProductFilters {
  search?: string;
  categoryId?: number;
  partsBrandId?: number;
  carModelId?: number;
  isActive?: boolean;
  isOffer?: boolean;
  /** in_stock | out_of_stock */
  stock?: 'in_stock' | 'out_of_stock';
  /** retail | wholesale | none | any */
  callForPrice?: 'retail' | 'wholesale' | 'none' | 'any';
  sortBy?: AdminProductSortBy;
  sortDir?: AdminProductSortDir;
  page?: number;
  perPage?: number;
}

export interface AdminProductPage {
  items: AdminProductListItemVM[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
}

function toAdminProductListItem(p: {
  id: string;
  sku: string;
  name: string;
  categoryId: number;
  category: { name: string };
  partsBrandId: number;
  partsBrand: { name: string };
  compatibilities: { carModelId: number; carModel: { name: string } }[];
  wholesalePrice: bigint;
  cashDiscountPct: unknown;
  retailPriceDiffPct: unknown;
  retailDiscountPct: unknown;
  stock: number;
  isActive: boolean;
  isOffer: boolean;
  callForPriceRetail: boolean;
  callForPriceWholesale: boolean;
  mainImage: string | null;
}): AdminProductListItemVM {
  const fields = {
    wholesalePrice: p.wholesalePrice,
    cashDiscountPct: Number(p.cashDiscountPct),
    retailPriceDiffPct: Number(p.retailPriceDiffPct),
    retailDiscountPct: Number(p.retailDiscountPct),
  };
  const carTypes = p.compatibilities.map((c) => c.carModel.name);
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    categoryId: p.categoryId,
    categoryName: p.category.name,
    partsBrandId: p.partsBrandId,
    partsBrandName: p.partsBrand.name,
    carModelIds: p.compatibilities.map((c) => c.carModelId),
    carType: carTypes.join('، '),
    wholesalePrice: Number(p.wholesalePrice),
    cashDiscountPct: fields.cashDiscountPct,
    retailPriceDiffPct: fields.retailPriceDiffPct,
    retailDiscountPct: fields.retailDiscountPct,
    retailPrice: computeRetailPrice(fields),
    retailFinal: computeRetailFinal(fields),
    stock: p.stock,
    isActive: p.isActive,
    isOffer: p.isOffer,
    callForPriceRetail: p.callForPriceRetail,
    callForPriceWholesale: p.callForPriceWholesale,
    mainImage: p.mainImage,
  };
}

function adminProductOrderBy(
  sortBy: AdminProductSortBy | undefined,
  sortDir: AdminProductSortDir | undefined,
) {
  const dir = sortDir === 'asc' ? ('asc' as const) : ('desc' as const);
  switch (sortBy) {
    case 'name':
      return { name: dir };
    case 'category':
      return { category: { name: dir } };
    case 'partsBrand':
      return { partsBrand: { name: dir } };
    case 'wholesalePrice':
      return { wholesalePrice: dir };
    case 'retailPrice':
      // Retail is derived from wholesale + diff%; sort by those inputs.
      return [{ retailPriceDiffPct: dir }, { wholesalePrice: dir }];
    case 'stock':
      return { stock: dir };
    case 'isActive':
      return { isActive: dir };
    case 'isOffer':
      return { isOffer: dir };
    case 'createdAt':
      return { createdAt: dir };
    default:
      return { createdAt: 'desc' as const };
  }
}

export async function getProductsAdmin(
  filters: AdminProductFilters = {},
): Promise<AdminProductPage> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = Math.min(100, Math.max(1, filters.perPage ?? 20));

  return safeQuery(
    'getProductsAdmin',
    async () => {
      const where = buildAdminProductWhere({
        search: filters.search,
        categoryId: filters.categoryId,
        partsBrandId: filters.partsBrandId,
        carModelId: filters.carModelId,
        isActive: filters.isActive,
        isOffer: filters.isOffer,
        stock: filters.stock,
        callForPrice: filters.callForPrice,
      });

      const orderBy = adminProductOrderBy(filters.sortBy, filters.sortDir);

      const [rows, total] = await Promise.all([
        prisma.product.findMany({
          where,
          include: {
            category: true,
            partsBrand: true,
            compatibilities: {
              include: { carModel: true },
              orderBy: { id: 'asc' },
            },
          },
          orderBy,
          skip: (page - 1) * perPage,
          take: perPage,
        }),
        prisma.product.count({ where }),
      ]);

      return {
        items: rows.map(toAdminProductListItem),
        total,
        page,
        perPage,
        pageCount: Math.max(1, Math.ceil(total / perPage)),
      };
    },
    { items: [], total: 0, page, perPage, pageCount: 1 },
  );
}

export async function getProductAdminById(id: string) {
  return safeQuery(
    `getProductAdminById:${id}`,
    async () => {
      const row = await prisma.product.findUnique({
        where: { id },
        include: {
          images: { orderBy: { sortOrder: 'asc' } },
          compatibilities: {
            include: { carModel: true },
            orderBy: { id: 'asc' },
          },
        },
      });
      if (!row) return null;
      const galleryUrls = row.images.map((img) => img.url);
      // Ensure main image is present in the gallery list for the editor.
      const images =
        row.mainImage && !galleryUrls.includes(row.mainImage)
          ? [row.mainImage, ...galleryUrls]
          : galleryUrls.length > 0
            ? galleryUrls
            : row.mainImage
              ? [row.mainImage]
              : [];
      return {
        id: row.id,
        sku: row.sku,
        name: row.name,
        partsBrandId: row.partsBrandId,
        categoryId: row.categoryId,
        markupSource:row.markupSource,
        carModelIds: row.compatibilities.map((c) => c.carModelId),
        wholesalePrice: Number(row.wholesalePrice),
        buyPrice: row.buyPrice != null ? Number(row.buyPrice) : null,
        cashDiscountPct: Number(row.cashDiscountPct),
        retailPriceDiffPct: Number(row.retailPriceDiffPct),
        retailDiscountPct: Number(row.retailDiscountPct),
        isOffer: row.isOffer,
        callForPriceRetail: row.callForPriceRetail,
        callForPriceWholesale: row.callForPriceWholesale,
        isActive: row.isActive,
        stock: row.stock,
        origin: row.origin,
        unit: row.unit,
        mainImage: row.mainImage,
        images,
        description: row.description,
        metaTitle: row.metaTitle,
        metaDescription: row.metaDescription,
        imageAlt: row.imageAlt,
      };
    },
    null,
  );
}
