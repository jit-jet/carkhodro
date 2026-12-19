import StoreTabs, { selectedStore, type StorePageProps } from '@/src/components/admin/StoreTabs';
import { getSiteSettings } from "@/actions/admin-settings"; import RobotsForm from "@/src/components/admin/RobotsForm"; import { PageHeader } from "@/src/components/admin/AdminUI";
export default async function RobotsPage(props: StorePageProps) {
  const store = await selectedStore(props);
 return <div><PageHeader title="مدیریت Robots" description="کنترل نمایه‌سازی و دنبال‌کردن لینک‌ها" /><StoreTabs store={store} />
      <RobotsForm key={store} store={store} initial={await getSiteSettings(store)} /></div>; }
