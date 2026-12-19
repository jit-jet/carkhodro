import type { Metadata, Viewport } from "next";
import "./globals.css";
import Toaster from "@/src/components/ui/Toaster";
import SiteAnalytics from "@/src/components/layout/SiteAnalytics";
import { getPublicSiteSettings } from "@/actions/site-settings";
import { buildRootMetadata } from "@/src/lib/site-branding";
import JsonLd from "@/src/components/seo/JsonLd";
import { Suspense } from 'react';
import { requestSiteUrl } from '@/src/lib/request-store';
import { StoreBrandProvider } from '@/src/components/StoreBrand';
import NativeRuntime from "@/src/components/native/NativeRuntime";
import NativeUpdateGate from "@/src/components/native/NativeUpdateGate";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicSiteSettings();
  return buildRootMetadata(settings, (await requestSiteUrl())('/'));
}

/**
 * True App Router root — just `<html>`/`<body>`, fonts and the global toast
 * viewport. Storefront chrome (header/footer) lives in `app/(site)/layout.tsx`;
 * `/admin/*` gets its own chrome instead. Keeping this shell free of any
 * route-specific UI is what lets both sub-trees coexist under one root layout.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-white text-charcoal font-sans antialiased flex flex-col">
        <Suspense fallback={null}><StoreShell>{children}</StoreShell></Suspense>
      </body>
    </html>
  );
}

async function StoreShell({ children }: { children: React.ReactNode }) {
  const settings = await getPublicSiteSettings();
  const siteUrl = await requestSiteUrl();
  return (
    <StoreBrandProvider value={{ name: settings.siteName, logo: settings.logoUrl || '/logo.png' }}>
        <JsonLd data={[
          { '@context': 'https://schema.org', '@type': 'Organization', name: settings.siteName, url: siteUrl('/'), logo: settings.logoUrl ? siteUrl(settings.logoUrl) : undefined },
          { '@context': 'https://schema.org', '@type': 'WebSite', name: settings.siteName, url: siteUrl('/'), potentialAction: { '@type': 'SearchAction', target: `${siteUrl('/products')}?q={search_term_string}`, 'query-input': 'required name=search_term_string' } },
        ]} />
        <NativeUpdateGate>{children}</NativeUpdateGate>
        <NativeRuntime />
        {/* Global toast viewport — driven by the cart UI store. */}
        <Toaster />
        <SiteAnalytics
          analyticsId={settings.googleAnalyticsId || settings.analyticsId}
          tagManagerId={settings.googleTagManagerId}
        />
    </StoreBrandProvider>
  );
}
