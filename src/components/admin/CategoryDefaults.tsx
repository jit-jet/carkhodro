'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveCategoryDefaults } from '@/actions/admin-retail-pricing';
import { parseMarkup } from '@/src/lib/retail-markup';
import { Card, CardHeader, Button, Input } from './AdminUI';

export type CategoryRule = {
  id: number;
  name: string;
  pct: number | null;
  count: number;
};
const fa = (n: number) => n.toLocaleString('fa-IR');
export default function CategoryDefaults({
  rows,
  general,
  choose,
}: {
  rows: CategoryRule[];
  general: number;
  choose: (id: number, pct: number) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState<Record<number, string>>({});
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [batch, setBatch] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, start] = useTransition();
  const shown = rows.filter((c) => c.name.includes(search.trim()));
  const input = (c: CategoryRule) => values[c.id] ?? String(c.pct ?? '');
  const invalid = (c: CategoryRule) =>
    !!input(c).trim() && parseMarkup(input(c)) === null;
  const changed = rows.filter((c) => parseMarkup(input(c)) !== c.pct);
  function edit(ids: number[], v: string) {
    setValues((prev) => ({
      ...prev,
      ...Object.fromEntries(ids.map((id) => [id, v])),
    }));
    setNotice('');
  }
  function save() {
    setNotice('');
    start(async () => {
      try {
        const r = await saveCategoryDefaults(
          changed.map((c) => ({ id: c.id, previous: c.pct, input: input(c) }))
        );
        if (!r.ok) return setNotice(r.error);
        setValues({});
        setSelected([]);
        setBatch('');
        setNotice(
          'پیش‌فرض دسته‌ها ذخیره شد. درصد هیچ محصول موجودی تغییر نکرد.'
        );
        router.refresh();
      } catch {
        setNotice('اتصال به سرور برقرار نشد. صفحه را تازه کنید.');
      }
    });
  }
  return (
    <Card>
      <CardHeader
        title="پیش‌فرض دسته‌بندی محصولات جدید"
        description="خالی یعنی استفاده از درصد عمومی. صفر یک درصد اختصاصی معتبر است. تغییر این جدول روی کالاهای قبلی اعمال نمی‌شود."
      />
      <fieldset disabled={pending} className="space-y-4 min-w-0 p-5">
        <div className="flex flex-wrap gap-3 items-center">
          <div>
            <Input
              placeholder="جست‌وجوی دسته‌بندی"
              aria-label="جست‌وجوی دسته‌بندی"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected([]);
              }}
            />
          </div>
          <div className="w-36">
            <Input
              placeholder="درصد گروهی"
              aria-label="درصد گروهی"
              dir="ltr"
              inputMode="decimal"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
            />
          </div>
          <Button
            variant="secondary"
            disabled={!selected.length || parseMarkup(batch) === null}
            onClick={() => edit(selected, batch)}
          >
            تنظیم برای {fa(selected.length)} دسته
          </Button>
          <Button
            variant="ghost"
            disabled={!selected.length}
            onClick={() => edit(selected, '')}
          >
            بازگشت منتخب‌ها به عمومی
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-right text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="p-3">
                  <input
                    type="checkbox"
                    aria-label="انتخاب دسته‌های نمایش داده شده"
                    checked={
                      !!shown.length &&
                      shown.every((c) => selected.includes(c.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? shown.map((c) => c.id) : []
                      )
                    }
                  />
                </th>
                {[
                  'دسته‌بندی',
                  'تعداد کالا',
                  'درصد اختصاصی',
                  'درصد نهایی',
                  'منبع',
                  'کالاهای موجود',
                ].map((x) => (
                  <th key={x} className="p-3">
                    {x}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const pct = parseMarkup(input(c));
                return (
                  <tr key={c.id} className="border-b border-gray-100">
                    <td className="p-3">
                      <input
                        type="checkbox"
                        aria-label={'انتخاب ' + c.name}
                        checked={selected.includes(c.id)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, c.id]
                              : selected.filter((id) => id !== c.id)
                          )
                        }
                      />
                    </td>
                    <td className="p-3 font-semibold">{c.name}</td>
                    <td className="p-3">{fa(c.count)}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <div className="w-24">
                          <Input
                            aria-label={'درصد ' + c.name}
                            aria-invalid={invalid(c)}
                            dir="ltr"
                            inputMode="decimal"
                            value={input(c)}
                            placeholder="عمومی"
                            onChange={(e) => edit([c.id], e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="text-xs underline"
                          onClick={() => edit([c.id], '')}
                        >
                          عمومی
                        </button>
                      </div>
                    </td>
                    <td className="p-3 font-bold">
                      {invalid(c) ? '—' : fa(pct ?? general) + '٪'}
                    </td>
                    <td className="p-3">
                      {invalid(c)
                        ? 'نامعتبر'
                        : pct === null
                        ? 'عمومی'
                        : 'اختصاصی'}
                    </td>
                    <td className="p-3">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={
                          !c.count || !!changed.length || rows.some(invalid)
                        }
                        onClick={() => choose(c.id, c.pct ?? general)}
                      >
                        بررسی اعمال جداگانه
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!shown.length && <p className="p-3">دسته‌ای پیدا نشد.</p>}
        </div>
        {rows.some(invalid) && (
          <p className="text-red-700">
            درصد باید بین صفر و ۱۰۰ با حداکثر دو رقم اعشار باشد.
          </p>
        )}
        <Button disabled={!changed.length || rows.some(invalid)} onClick={save}>
          ذخیره پیش‌فرض‌ها ({fa(changed.length)} تغییر)
        </Button>
        <p role="status" className="text-sm">
          {notice}
        </p>
      </fieldset>
    </Card>
  );
}
