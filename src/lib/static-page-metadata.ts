import type { Metadata } from 'next';
import { cacheLife, cacheTag } from 'next/cache';
import { prisma } from '@/src/lib/prisma';
import { requestSiteUrl } from './request-store';
import { brandText } from './storefront';
import { getPublicSiteSettings } from '@/actions/site-settings';

export async function buildStaticPageMetadata(
  path: string,
  fallback: { title: string; description: string },
): Promise<Metadata> {
  const siteUrl = await requestSiteUrl();
  const { siteName } = await getPublicSiteSettings();
  return cachedMetadata(path, fallback, siteUrl(path), siteName);
}

async function cachedMetadata(path: string, fallback: { title: string; description: string }, canonical: string, siteName: string): Promise<Metadata> {
  'use cache';
  cacheLife('days');
  cacheTag(`static-page-seo:${path}`);

  const row = await prisma.staticPageSeo.findUnique({ where: { path } });
  const title = brandText(row?.metaTitle?.trim() || fallback.title, siteName);
  const description = brandText(row?.metaDescription?.trim() || fallback.description, siteName);
  const image = row?.ogImageUrl?.trim();

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName, locale: 'fa_IR', type: 'website',
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}
