import { requestStore } from '@/src/lib/request-store';
import { stores, storeOrigin } from '@/src/lib/storefront';
import { getPublicSiteSettings } from '@/actions/site-settings';
/**
 * Invoice detail — «فاکتور».
 * Printable wholesale sales invoice for one order. Scoped to the owner;
 * streams inside <Suspense>.
 */

import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getInvoice } from '@/actions/dashboard-orders';
import PrintButton from '@/src/components/dashboard/PrintButton';
import InvoicePrint from '@/src/components/dashboard/InvoicePrint';
import { getInvoiceSeller } from '@/src/lib/invoice-seller';
import { ORDER_STATUS_STYLE } from '@/src/lib/order-labels';

export const metadata: Metadata = {
  title: 'فاکتور',
};

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<InvoiceSkeleton />}>
      <InvoiceContent params={params} />
    </Suspense>
  );
}

async function InvoiceContent({ params }: { params: Promise<{ id: string }> }) {
  const store = await requestStore();
  const { siteName, logoUrl } = await getPublicSiteSettings();
  const { id } = await params;
  const [invoice, seller] = await Promise.all([getInvoice(id), getInvoiceSeller()]);
  if (!invoice) notFound();

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center gap-2 text-xs font-normal text-gray-600">
        <span>{invoice.sourceTypeLabel}</span>
        <span className={[
          'rounded-full border px-2.5 py-1 font-bold',
          ORDER_STATUS_STYLE[invoice.status],
        ].join(' ')}>{invoice.statusLabel}</span>
      </div>
      <div className="no-print flex items-center justify-between gap-3 flex-wrap">
        <Link
          href="/dashboard/orders"
          className="flex items-center gap-1.5 text-sm font-semibold text-charcoal hover:text-accent-dark transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          بازگشت به سفارشات
        </Link>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href={`/dashboard/orders/${invoice.id}/survey`}
            className="text-sm font-semibold text-sky-600 bg-sky-50 hover:bg-sky-100 px-4 py-2 rounded-xl transition-colors"
          >
            {invoice.hasSurvey ? 'ویرایش نظرسنجی' : 'ثبت نظرسنجی'}
          </Link>
          <PrintButton label="چاپ / ذخیره PDF" />
        </div>
      </div>

      <div className="print-area invoice-mobile-scroll bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-6 lg:p-8 print:rounded-none print:border-0 print:shadow-none print:p-0">
        <InvoicePrint invoice={invoice} seller={{ ...seller, brandName: siteName, website: stores[store].host, websiteUrl: storeOrigin(store), logoUrl: logoUrl || '/logo.png' }} />
      </div>

      <div className="no-print flex justify-center pt-1 pb-4">
        <PrintButton label="چاپ / ذخیره PDF" />
      </div>
    </div>
  );
}

function InvoiceSkeleton() {
  return <div className="bg-white rounded-2xl border border-gray-100 shadow-sm h-[32rem] animate-pulse" />;
}
