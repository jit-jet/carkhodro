import StoreTabs, { selectedStore, type StorePageProps } from '@/src/components/admin/StoreTabs';
import type { Metadata } from "next";
import { getSiteSettings } from "@/actions/admin-settings";
import GlobalSeoForm from "@/src/components/admin/GlobalSeoForm";
import { PageHeader } from "@/src/components/admin/AdminUI";

export const metadata: Metadata = { title: "سئوی عمومی | پنل مدیریت" };
export default async function GlobalSeoPage(props: StorePageProps) {
  const store = await selectedStore(props);

  return <div><PageHeader title="سئوی عمومی" description="متادیتا، ابزارهای گوگل و تنظیمات پیش‌فرض سئو" /><StoreTabs store={store} />
      <GlobalSeoForm key={store} store={store} initial={await getSiteSettings(store)} /></div>;
}
