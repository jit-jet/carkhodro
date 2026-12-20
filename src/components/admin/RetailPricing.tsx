'use client';

import CategoryDefaults, {type CategoryRule} from './CategoryDefaults';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { applyMarkup, previewMarkup, saveDefaultMarkup, type MarkupPreview } from '@/actions/admin-retail-pricing';
import { type MarkupScope, parseMarkup } from '@/src/lib/retail-markup';
import { Button, Card, CardHeader, FormError, FormSuccess, Input, Select } from './AdminUI';

const scopes = {
  search: 'جست‌وجوی نام یا کد کالا',
  category: 'دسته‌بندی',
  brand: 'برند قطعه',
  car: 'مدل خودرو',
  all: 'همه محصولات',
  product: 'یک محصول',
};
const fa = (n: number) => n.toLocaleString('fa-IR');
type Options = {category:CategoryRule[]} & Record<'brand' | 'car', { id: number; name: string }[]>;

export default function RetailPricing({ initial, options }: { initial: number; options: Options }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(String(initial));
  const [pct, setPct] = useState(String(initial));
  const [scope, setScope] = useState<MarkupScope>({ kind: 'search', value: '' });
  const [selected, setSelected] = useState('');
  const [preview, setPreview] = useState<MarkupPreview | null>(null);
  const [notice, setNotice] = useState<{ section: 'new' | 'existing'; error?: string; success?: string }>();
  const [pending, start] = useTransition();
  const kind = scope.kind;
  const list = kind === 'category' || kind === 'brand' || kind === 'car' ? options[kind] : null;
  const valid = parseMarkup(pct) !== null && (kind === 'all' || !!scope.value.trim());

  function reset() {
    setPreview(null);
    setNotice(undefined);
  }
  function perform(section: 'new' | 'existing', fn: () => Promise<void>) {
    setNotice(undefined);
    start(async () => {
      try { await fn(); }
      catch { setNotice({ section, error: 'ارتباط با سرور برقرار نشد. صفحه را تازه کنید و نتیجه را بررسی کنید.' }); }
    });
  }
  function message(section: 'new' | 'existing') {
    if (notice?.section !== section) return null;
    return <div role="status">{notice.error ? <FormError message={notice.error} /> : <FormSuccess message={notice.success ?? ''} />}</div>;
  }
  function save() {
    perform('new', async () => {
      const result = await saveDefaultMarkup(draft);
      if (!result.ok) return setNotice({ section: 'new', error: result.error });
      setSaved(result.data);
      setPct(String(result.data));
      setPreview(null);
      setNotice({ section: 'new', success: 'پیش‌فرض ذخیره شد. قیمت محصولات موجود تغییری نکرد.' });
      router.refresh();
    });
  }
  function inspect(target: MarkupScope) {
    setPreview(null);
    perform('existing', async () => {
      const result = await previewMarkup(target, pct);
      if (!result.ok) return setNotice({ section: 'existing', error: result.error });
      setPreview(result.data);
    });
  }
  function apply() {
    if (!preview?.count) return;
    if (!window.confirm('اختلاف قیمت ' + fa(preview.count) + ' محصول به ' + fa(Number(parseMarkup(pct))) + '٪ تغییر کند؟')) return;
    perform('existing', async () => {
      const result = await applyMarkup(scope, pct, preview.token);
      setPreview(null);
      if (!result.ok) return setNotice({ section: 'existing', error: result.error });
      setNotice({ section: 'existing', success: 'اختلاف قیمت ' + fa(result.data) + ' محصول به‌روز شد.' });
      router.refresh();
    });
  }

  return <div className="space-y-5">
    <Card>
      <CardHeader title="پیش‌فرض محصولات جدید" description="برای محصولات جدید پنل و کالاهای تازه‌وارد از حسابفا استفاده می‌شود." />
      <form className="space-y-3 p-5" onSubmit={e => { e.preventDefault(); save(); }}>
        <fieldset disabled={pending} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-2 text-sm font-semibold">اختلاف قیمت (درصد)
            <Input dir="ltr" inputMode="decimal" value={draft} onChange={e => { setDraft(e.target.value); setNotice(undefined); }} />
          </label>
          <Button disabled={parseMarkup(draft) === null || parseMarkup(draft) === saved}>ذخیره پیش‌فرض</Button>
          <span className="py-2 text-sm text-gray-600">پیش‌فرض فعلی {fa(saved)}٪</span>
        </fieldset>
        <p className="text-xs text-gray-500">عدد بین ۰ تا ۱۰۰ با حداکثر دو رقم اعشار وارد کنید. برای هر کالا می‌توانید درصد جداگانه ثبت کنید.</p>
        {message('new')}
      </form>
    </Card>
    <CategoryDefaults general={saved} rows={options.category} choose={(id,value)=>{
      reset();setScope({kind:'category',value:String(id),automaticOnly:true});setPct(String(value));
      document.getElementById('existing-markup')?.scrollIntoView({behavior:'smooth'});
    }}/>
    <div id="existing-markup" className="scroll-mt-24"/>
    <Card>
      <CardHeader title="تغییر محصولات موجود" description="برای تغییر یک کالا، نام یا کد آن را جست‌وجو کنید و در پیش‌نمایش «فقط این کالا» را بزنید." />
      <fieldset disabled={pending} className="min-w-0 space-y-4 p-5">
        <form className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={e => { e.preventDefault(); if (valid) inspect(scope); }}>
          <label className="grid gap-2 text-sm font-semibold">محدوده تغییر
            <Select value={kind} onChange={e => { reset(); setScope({ kind: e.target.value as MarkupScope['kind'], value: '', ...(e.target.value==='category'?{automaticOnly:true}:{}) }); }}>
              {Object.entries(scopes).map(([key, title]) => key === 'product' && kind !== key ? null : <option key={key} value={key}>{title}</option>)}
            </Select>
          </label>
          {list ? <label className="grid gap-2 text-sm font-semibold">{scopes[kind]}
            <Select value={scope.value} onChange={e => { reset(); setScope({ kind, value: e.target.value, ...(kind==='category'?{automaticOnly:true}:{}) }); }}>
              <option value="">انتخاب کنید</option>
              {list.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
          </label> : kind === 'search' ? <label className="grid gap-2 text-sm font-semibold">نام یا کد کالا
            <Input maxLength={150} value={scope.value} onChange={e => { reset(); setScope({ kind, value: e.target.value }); }} placeholder="مثلاً لنت ترمز" />
          </label> : <p className="text-sm font-bold text-amber-800">{kind === 'all' ? 'شامل همه کالاهای فعال و غیرفعال' : selected}</p>}
          <label className="grid gap-2 text-sm font-semibold">اختلاف جدید (درصد)
            <Input dir="ltr" inputMode="decimal" value={pct} onChange={e => { reset(); setPct(e.target.value); }} />
          </label>
          <Button variant="secondary" disabled={!valid}>{pending ? 'در حال پردازش…' : 'پیش‌نمایش تغییرات'}</Button>
        </form>
        {kind==='category'&& <div className="rounded-xl bg-amber-50 p-4 text-sm space-y-3">
          <label className="flex gap-2 items-center"><input type="checkbox" checked={!scope.automaticOnly} onChange={e=>{reset();setScope({...scope,automaticOnly:!e.target.checked})}}/>شامل کالاهای قدیمی، دستی و گروهی هم بشود</label>
          <p>{scope.automaticOnly?'فقط کالاهای دارای منبع عمومی یا دسته‌بندی انتخاب می‌شوند.':'هشدار! همه کالاهای این دسته، از جمله کالاهای قدیمی و دستی، در محدوده تغییر هستند.'} درصدهایی که گروهی تغییر کنند با جابه‌جایی دسته ثابت می‌مانند.</p>
        </div>}
        <button type="button" className="text-sm font-semibold text-accent-dark underline" onClick={() => {
          reset();setPct(String((kind==='category'?options.category.find(c=>String(c.id)===scope.value)?.pct:null)??saved));
        }}>استفاده از پیش‌فرض {kind==='category'?'این دسته':'عمومی'}</button>
        {parseMarkup(pct) === null && <FormError message="درصد بین ۰ و ۱۰۰ با حداکثر دو رقم اعشار وارد کنید." />}
        {message('existing')}
        {preview && (preview.total === 0 ? <p role="status">کالایی پیدا نشد.</p> : <>
          <div className="rounded-xl bg-amber-50 p-4 text-sm leading-7" role="status">
            از {fa(preview.total)} کالای منطبق، درصد {fa(preview.count)} کالا تغییر می‌کند.
            {preview.total > preview.samples.length && ' فقط ۲۰ نمونه نمایش داده شده است. تغییر روی همه نتایج اعمال می‌شود.'}
            <p>مبلغ‌ها به تومان و پس از تخفیف تک‌فروشی هستند. قیمت عمده و درصد تخفیف تغییر نمی‌کنند.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-right text-sm">
              <thead className="bg-gray-50 text-gray-600"><tr>{['محصول و کد', 'درصد فعلی', 'عمده', 'تک فعلی', 'تک جدید', ''].map(title => <th className="p-3" key={title}>{title}</th>)}</tr></thead>
              <tbody>{preview.samples.map(p => <tr key={p.id} className="border-b border-gray-100">
                <td className="p-3">{p.name}<div className="text-xs text-gray-500">{p.sku}</div></td>
                <td className="p-3">{fa(p.pct)}٪</td><td className="p-3">{fa(p.wholesale)}</td>
                <td className="p-3">{fa(p.before)}</td><td className="p-3 font-bold">{fa(p.after)}</td>
                <td>{kind !== 'product' && <Button variant="ghost" size="sm" onClick={() => {
                  const target = { kind: 'product' as const, value: p.id };
                  setSelected(p.name + ' • ' + p.sku); setScope(target); inspect(target);
                }}>فقط این کالا</Button>}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <Button onClick={apply} disabled={!preview.count}>اعمال روی {fa(preview.count)} کالا</Button>
        </>)}
      </fieldset>
    </Card>
  </div>;
}
