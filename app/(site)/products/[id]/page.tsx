import { productSeo } from '@/src/lib/catalog-seo';
import { headers } from 'next/headers';
import { requestSiteUrl } from '@/src/lib/request-store';
import { requestStore } from '@/src/lib/request-store';
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getProductById, getRelatedProducts, withViewerPricing, withViewerProduct } from '@/actions/products';
import { recordProductView } from '@/actions/product-views';
import { getProductReviews } from '@/actions/reviews';
import { getPublicSiteSettings } from '@/actions/site-settings';
import ImageGallery    from '@/src/components/pdp/ImageGallery';
import CartActions     from '@/src/components/pdp/CartActions';
import ProductVisitTracker from '@/src/components/pdp/ProductVisitTracker';
import ProductComments from '@/src/components/pdp/ProductComments';
import RelatedProducts from '@/src/components/pdp/RelatedProducts';
import CallForPrice    from '@/src/components/product/CallForPrice';
import WishlistButton  from '@/src/components/product/WishlistButton';
import CompareButton   from '@/src/components/product/CompareButton';
import CashDiscountBadge from '@/src/components/product/CashDiscountBadge';
import { getCurrentUser } from '@/src/lib/session';
import { primaryContactPhone } from '@/src/lib/site-settings-display';
import type { Metadata } from 'next';
import { prisma } from '@/src/lib/prisma';
import { plainText } from '@/src/lib/seo';
import JsonLd from '@/src/components/seo/JsonLd';
import Link from 'next/link';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const siteUrl = await requestSiteUrl();
  const { id } = await params;
  const product = await prisma.product.findFirst({ where: { id, isActive: true }, select: { name: true, sku: true, category: { select: { name: true } }, description: true, metaTitle: true, metaDescription: true, mainImage: true, imageAlt: true } });
  if (!product) return { title: 'محصول یافت نشد', robots: { index: false } };
  const { siteName } = await getPublicSiteSettings();
  const { title, description } = productSeo(product, await requestStore(), siteName);
  const url = siteUrl(`/products/${id}`);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, images: product.mainImage && product.mainImage !== '/logo.png' ? [{ url: product.mainImage, alt: product.imageAlt || product.name }] : undefined } };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatPrice(price: number) {
  return price.toLocaleString('fa-IR') + ' تومان';
}

const ORIGIN_FLAGS: Record<string, string> = {
  'آلمان':   '🇩🇪',
  'ژاپن':   '🇯🇵',
  'ایران':   '🇮🇷',
  'کره':    '🇰🇷',
  'فرانسه': '🇫🇷',
  'چین':    '🇨🇳',
};

function StarDisplay({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5" dir="ltr">
      {[1, 2, 3, 4, 5].map(i => (
        <svg key={i} width="16" height="16" viewBox="0 0 24 24">
          <path
            d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
            fill={i <= rating ? '#F4C232' : '#E5E7EB'}
            stroke={i <= rating ? '#D89B1F' : '#D1D5DB'}
            strokeWidth="0.5"
          />
        </svg>
      ))}
    </span>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

// `params` is request-time data under Cache Components. Rather than enumerate
// every id at build (which would require DB access during `next build`), the
// product detail streams inside a Suspense boundary while a skeleton ships in
// the static shell. The data itself is still cached via `getProductById`.
export default function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<ProductDetailSkeleton />}>
      <ProductDetail params={params} />
    </Suspense>
  );
}

async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  const siteUrl = await requestSiteUrl();
  const { id } = await params;
  const rawProduct = await getProductById(id);
  if (!rawProduct) notFound();
  const product = (await withViewerProduct(rawProduct))!;

  // Automated crawls should not change most-viewed rankings.
  const agent = (await headers()).get('user-agent') || '';
  if (!/bot|crawler|spider|StorefrontAudit/i.test(agent)) void recordProductView(product.id);

  const [relatedProducts, comments, settings, user] = await Promise.all([
    withViewerPricing(await getRelatedProducts(product.id, product.categoryId)),
    getProductReviews(product.id),
    getPublicSiteSettings(),
    getCurrentUser(),
  ]);
  const shopPhone = primaryContactPhone(settings, await requestStore());
  const trackVisit = user?.role === 'RETAIL' || user?.role === 'WHOLESALE';
  const flag = ORIGIN_FLAGS[product.origin] ?? '🏭';

  const compatibleLabel =
    product.compatibleCars.length > 0
      ? product.compatibleCars.map((c) => `${c.brandName} — ${c.name}`).join('، ')
      : '—';

  const attrs: [string, string][] = [
    ['کد',             product.sku],
    ['واحد',           product.unit],
    ['دسته‌های کالا',  product.categoryLabel],
    ['نام برند',       product.brand],
    ['مدل خودرو',      compatibleLabel],
    ['کشور سازنده',    `${flag} ${product.origin}`],
  ];

  return (
    <div className="bg-silver-light min-h-screen overflow-x-clip" dir="rtl">
      {trackVisit && <ProductVisitTracker productId={product.id} />}
      <JsonLd data={[
        { '@context': 'https://schema.org', '@type': 'Product', name: product.name, sku: product.sku, image: product.images.filter(url => !['/logo.png', settings.logoUrl].includes(url)).map(siteUrl), description: plainText(product.description) || product.name, brand: { '@type': 'Brand', name: product.brand }, offers: product.callForPrice || product.price <= 0 || product.stock < 1 ? undefined : { '@type': 'Offer', url: siteUrl(`/products/${product.id}`), priceCurrency: 'IRR', price: product.price * 10, availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' }, aggregateRating: product.reviewCount > 0 && product.rating > 0 ? { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.reviewCount } : undefined, review: comments.map((review) => ({ '@type': 'Review', author: { '@type': 'Person', name: review.author }, reviewRating: { '@type': 'Rating', ratingValue: review.rating }, reviewBody: review.text })) },
        { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'خانه', item: siteUrl('/') }, { '@type': 'ListItem', position: 2, name: 'محصولات', item: siteUrl('/products') }, { '@type': 'ListItem', position: 3, name: product.name, item: siteUrl(`/products/${product.id}`) }] },
      ]} />

      {/* ── Breadcrumb ──────────────────────────────────────────── */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <nav className="flex min-w-0 items-center gap-2 text-sm text-gray-500 flex-wrap" aria-label="breadcrumb">
            <Link href="/" className="hover:text-accent transition-colors">خانه</Link>
            <span className="text-gray-300">/</span>
            <Link href="/products" className="hover:text-accent transition-colors">محصولات</Link>
            <span className="text-gray-300">/</span>
            <span className="min-w-0 text-charcoal font-medium line-clamp-1">{product.name}</span>
          </nav>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">

        {/* ── Top: gallery + info ─────────────────────────────────── */}
        <div className="grid min-w-0 grid-cols-1 lg:grid-cols-2 gap-6 items-start">

          {/* Image gallery */}
          <ImageGallery
            images={product.images}
            name={product.name}
          />

          {/* Product info card */}
          <div className="min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6 space-y-5">

            {/* Category tag */}
            <span className="inline-block bg-silver-light text-gray-500 text-xs font-medium px-3 py-1 rounded-full">
              {product.categoryLabel}
            </span>

            {/* Title */}
            <h1 className="text-xl lg:text-2xl font-bold text-charcoal leading-8 [overflow-wrap:anywhere]">
              {product.name}
            </h1>
            {product.cashDiscount && <CashDiscountBadge percent={product.cashDiscount} className="w-fit" />}

            {/* Rating + review count */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <StarDisplay rating={Math.round(product.rating)} />
              <span className="text-sm font-semibold text-charcoal">{product.rating.toFixed(1)}</span>
              <span className="text-sm text-gray-400">
                ({product.reviewCount.toLocaleString('fa-IR')} نظر)
              </span>
              <span className="text-gray-200">|</span>
              <span className="text-sm text-gray-400">
                {product.salesCount.toLocaleString('fa-IR')} فروش
              </span>
            </div>

            {/* Price box */}
            <div className="bg-silver-light rounded-xl px-5 py-4">
              {product.stock < 1 ? (
                <p className="text-lg font-bold text-red-600">ناموجود</p>
              ) : product.callForPrice ? (
                <CallForPrice phone={shopPhone} />
              ) : (
                <>
                  {product.oldPrice && (
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm text-gray-400 line-through">
                        {formatPrice(product.oldPrice)}
                      </span>
                      {product.discount && (
                        <span className="shop-discount bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                          {product.discount}٪ تخفیف
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-xl sm:text-2xl font-bold shop-price text-accent-dark [overflow-wrap:anywhere]">
                    {formatPrice(product.price)}
                  </p>
                </>
              )}
            </div>

            {/* Attributes table */}
            <div className="border border-gray-100 rounded-xl overflow-hidden">
              <table className="w-full table-fixed text-sm">
                <tbody>
                  {attrs.map(([label, value], i) => (
                    <tr key={label} className={i % 2 === 0 ? 'bg-white' : 'bg-gray-50/60'}>
                      <td className="w-28 border-b border-gray-100 px-3 py-2.5 text-gray-500 font-medium sm:w-36 sm:px-4">
                        {label}
                      </td>
                      <td className="border-b border-gray-100 px-3 py-2.5 text-charcoal [overflow-wrap:anywhere] sm:px-4">
                        {value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Cart actions */}
            <CartActions product={product} />

            {/* Wishlist + Compare */}
            <div className="flex items-stretch gap-2 sm:gap-3">
              <WishlistButton productId={product.id} productName={product.name} variant="full" />
              <CompareButton productId={product.id} productName={product.name} variant="full" />
            </div>

          </div>
        </div>

        {/* ── Description + Comments tabs ─────────────────────────── */}
        <div className="min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <ProductComments
            description={product.description}
            comments={comments}
            productId={product.id}
          />
        </div>

        {/* ── Related products ────────────────────────────────────── */}
        {relatedProducts.length > 0 && (
          <RelatedProducts products={relatedProducts} />
        )}

      </div>
    </div>
  );
}

function ProductDetailSkeleton() {
  return (
    <div className="bg-silver-light min-h-screen" dir="rtl">
      <div className="bg-white border-b border-gray-100 h-12" />
      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="h-[420px] bg-white rounded-2xl border border-gray-100" />
          <div className="h-[420px] bg-white rounded-2xl border border-gray-100" />
        </div>
        <div className="h-64 bg-white rounded-2xl border border-gray-100" />
      </div>
    </div>
  );
}
