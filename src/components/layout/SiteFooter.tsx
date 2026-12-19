import { requestStore } from '@/src/lib/request-store';
/**
 * Server footer shell — cached site settings, social links, and footer menus.
 * Contact phones are filtered by the current viewer role.
 */

import { getPublicSiteSettings, getSocialLinks } from '@/actions/site-settings';
import { getFooterLinks } from '@/actions/footer-links';
import Footer from '@/src/components/layout/Footer';

export default async function SiteFooter() {
  const [settings, socialLinks, footerLinks] = await Promise.all([
    getPublicSiteSettings(),
    getSocialLinks(),
    getFooterLinks(),
  ]);

  const quickLinks = footerLinks.filter((link) => link.group === 'QUICK');

  return (
    <Footer
      settings={settings}
      socialLinks={socialLinks}
      quickLinks={quickLinks}
      viewerRole={await requestStore()}
    />
  );
}
