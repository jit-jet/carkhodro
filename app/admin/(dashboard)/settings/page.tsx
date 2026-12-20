import StoreTabs, { selectedStore, type StorePageProps } from '@/src/components/admin/StoreTabs';
import { Suspense } from "react";
import type { Metadata } from "next";
import { getSiteSettings } from "@/actions/admin-settings";
import { PageHeader } from "@/src/components/admin/AdminUI";
import SettingsForm from "@/src/components/admin/SettingsForm";
import ThemeEditor from '@/src/components/admin/ThemeEditor';
import { readTheme } from '@/src/lib/store-theme-server';

export const metadata: Metadata = { title: "مدیریت دامنه‌های فروش | پنل مدیریت" };


export default function AdminSettingsPage({ searchParams }: StorePageProps) {
  return (
    <div>
      <PageHeader
        title="مدیریت دامنه‌های فروش"
        description="مدیریت برند، سئو، آنالیتیکس، اطلاعات هدر، فوتر و تماس فروشگاه"
      />
      <Suspense fallback={<SettingsSkeleton />}>
        <AdminSettingsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AdminSettingsContent({ searchParams }: StorePageProps) {
  const store = await selectedStore({ searchParams });
  const settings = await getSiteSettings(store);
  const [theme,other] = await Promise.all([readTheme(store),readTheme(store==='RETAIL'?'WHOLESALE':'RETAIL')]);
  return (
    <>
      <StoreTabs store={store} />
      <ThemeEditor key={'theme-'+store} store={store} initial={theme} other={other.state.live} />
      <SettingsForm key={store} store={store} initial={settings} />
    </>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-56 bg-white rounded-2xl border border-gray-100 animate-pulse" />
      <div className="h-40 bg-white rounded-2xl border border-gray-100 animate-pulse" />
      <div className="h-40 bg-white rounded-2xl border border-gray-100 animate-pulse" />
      <div className="h-64 bg-white rounded-2xl border border-gray-100 animate-pulse" />
    </div>
  );
}
