import { requestSiteUrl } from '@/src/lib/request-store';
import type { MetadataRoute } from 'next';
import { getPublicSiteSettings } from '@/actions/site-settings';


export default async function robots(): Promise<MetadataRoute.Robots> {
  const siteUrl = await requestSiteUrl();
  const settings = await getPublicSiteSettings();
  return {
    rules: settings.robotsIndex
      ? { userAgent: '*', allow: '/', disallow: ['/admin/', '/api/', '/dashboard/', '/checkout/'] }
      : { userAgent: '*', disallow: '/' },
    sitemap: siteUrl('/sitemap.xml'),
    host: siteUrl('/'),
  };
}
