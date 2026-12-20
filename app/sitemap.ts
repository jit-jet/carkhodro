import type { MetadataRoute } from 'next';
import { requestSiteUrl } from '@/src/lib/request-store';
import { prisma } from '@/src/lib/prisma';
import { getPublicSiteSettings } from '@/actions/site-settings';
import { MANAGED_STATIC_PAGES } from '@/src/lib/static-pages';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = await requestSiteUrl();
  if (!(await getPublicSiteSettings()).robotsIndex) return [];
  const active = { some: { isActive: true } };
  const [products, categories, brands, cars, posts, redirects] = await Promise.all([
    prisma.product.findMany({ where: { isActive: true }, select: { id: true }, orderBy: { id: 'asc' } }),
    prisma.category.findMany({ where: { isActive: true, products: active }, select: { key: true } }),
    prisma.partsBrand.findMany({ where: { isActive: true, products: active }, select: { slug: true } }),
    prisma.carModel.findMany({
      where: { isActive: true, carBrand: { isActive: true }, compatibilities: { some: { product: { isActive: true } } } },
      select: { name: true },
    }),
    prisma.post.findMany({ where: { isPublished: true }, select: { slug: true, updatedAt: true } }),
    prisma.seoRedirect.findMany({ select: { source: true } }),
  ]);
  const excluded = new Set(redirects.map(r => r.source));
  const paths = new Set<string>(['/', '/brands', ...MANAGED_STATIC_PAGES.map(p => p.path)]);
  if (!posts.length) paths.delete('/blog');
  // Product updatedAt also changes on page views. Only emit trustworthy lastmod values.
  for (const p of products) paths.add('/products/' + p.id);
  for (const c of categories) paths.add('/products?' + new URLSearchParams({ category: c.key }));
  for (const b of brands) paths.add('/products?' + new URLSearchParams({ brand: b.slug }));
  for (const c of cars) paths.add('/products?' + new URLSearchParams({ car: c.name }));
  return [
    ...[...paths].map(path => ({ url: siteUrl(path) })),
    ...posts.map(p => ({ url: siteUrl('/blog/' + encodeURIComponent(p.slug)), lastModified: p.updatedAt })),
  ].filter(entry => !excluded.has(decodeURI(new URL(entry.url).pathname)));
}
