'use client';
import { useState, useTransition } from 'react';
import { writeTheme } from '@/actions/admin-theme';
import { stores, type Store } from '@/src/lib/storefront';
import {
  labels,
  keys,
  hex,
  simple,
  defaults,
  contrast,
  same,
  on,
  type Key,
  type Operation,
  type Palette,
  type State,
} from '@/src/lib/store-theme';

const btn =
  'rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50';
function Swatches({ p }: { p: Palette }) {
  return (
    <span className="inline-flex gap-1 align-middle">
      {[p.primary, p.secondary, p.page, p.price].map((c, i) => (
        <i
          key={i}
          className="h-4 w-4 rounded-full border border-black/10"
          style={{ background: c }}
        />
      ))}
    </span>
  );
}

function Preview({ p, name }: { p: Palette; name: string }) {
  const [mobile, setMobile] = useState(false);
  const [detail, setDetail] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <strong className="text-sm me-auto">پیش‌نمایش نمونه</strong>
        <button className={btn} onClick={() => setMobile(!mobile)}>
          {mobile ? 'نمای دسکتاپ' : 'نمای موبایل'}
        </button>
        <button className={btn} onClick={() => setDetail(!detail)}>
          {detail ? 'صفحه اصلی' : 'صفحه محصول'}
        </button>
      </div>
      <div
        className="mx-auto overflow-hidden border rounded-2xl text-xs transition-all"
        style={{
          maxWidth: mobile ? 280 : 680,
          background: p.page,
          color: p.text,
          borderColor: p.border,
        }}
      >
        <div
          className="px-4 py-2"
          style={{ background: p.secondary, color: on(p.secondary) }}
        >
          پشتیبانی و پیگیری سفارش
        </div>
        <div
          className="p-4 flex justify-between items-center"
          style={{ background: p.header }}
        >
          <b className="text-base">{name}</b>
          <span>سبد خرید</span>
        </div>
        {!mobile && (
          <div
            className="p-3"
            style={{ background: p.primary, color: on(p.primary) }}
          >
            خانه　 محصولات　 برندها　 تماس با ما
          </div>
        )}
        <div className="p-4">
          <b>{detail ? 'خانه / محصولات / لنت ترمز' : 'محصولات منتخب'}</b>
          <div className={mobile || detail ? '' : 'grid grid-cols-2 gap-3'}>
            {(mobile || detail
              ? ['لنت ترمز جلو']
              : ['لنت ترمز جلو', 'دیسک ترمز']
            ).map((item) => (
              <div
                key={item}
                className="rounded-xl p-3 mt-3 border"
                style={{ background: p.card, borderColor: p.border }}
              >
                <span
                  className="rounded-full px-2 py-1"
                  style={{ background: p.discount, color: on(p.discount) }}
                >
                  ۱۰٪ تخفیف
                </span>
                <svg
                  aria-hidden
                  className="w-24 mx-auto my-2"
                  viewBox="0 0 100 80"
                >
                  <circle cx="50" cy="40" r="36" fill="#CBD5E1" />
                  <circle
                    cx="50"
                    cy="40"
                    r="26"
                    fill="none"
                    stroke="#64748B"
                    strokeWidth="9"
                    strokeDasharray="3 4"
                  />
                  <circle cx="50" cy="40" r="14" fill="#475569" />
                  <circle cx="50" cy="40" r="7" fill="#F8FAFC" />
                </svg>
                <b>{item}</b>
                <p className="mt-2" style={{ color: p.muted }}>
                  کد کالا ۱۲۷۶
                </p>
                <p className="font-bold my-3" style={{ color: p.price }}>
                  ۸۹۰٬۰۰۰ تومان
                </p>
                <span
                  style={{ backgroundColor: p.button, color: p.ink }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = p.hover)
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = p.button)
                  }
                  className="block rounded-lg text-center py-3 font-bold"
                >
                  افزودن به سبد
                </span>
              </div>
            ))}
          </div>
        </div>
        <div
          className="p-4"
          style={{ background: p.footer, color: on(p.footer) }}
        >
          {name}　 |　 راهنمای خرید
        </div>
        {mobile && (
          <div
            className="p-3 text-center"
            style={{ background: p.mobile, color: on(p.mobile) }}
          >
            خانه　 دسته‌ها　 سبد خرید
          </div>
        )}
      </div>
    </div>
  );
}

export default function ThemeEditor({
  store,
  initial,
  other,
}: {
  store: Store;
  initial: { state: State; revision: number };
  other: Palette;
}) {
  const [data, setData] = useState(initial);
  const { live, draft, saved, history } = data.state;
  const [p, setP] = useState(draft ?? live);
  const [advanced, setAdvanced] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<Partial<Palette>>({});
  const otherStore = store === 'RETAIL' ? 'WHOLESALE' : 'RETAIL';
  const dirty = !same(p, draft ?? live) || Object.keys(editing).length > 0;
  const pairs: [Key, Key][] = [
    ['button', 'ink'],
    ['hover', 'ink'],
    ['card', 'text'],
    ['card', 'price'],
    ['header', 'text'],
    ['page', 'text'],
    ['card', 'muted'],
  ];
  const warnings = pairs.filter(([a, b]) => contrast(p[a], p[b]) < 4.5);
  function load(next: Palette) {
    setP(next);
    setEditing({});
    setMessage(
      'رنگ‌ها در پیش‌نمایش قرار گرفتند. برای اعمال روی سایت، انتشار را بزنید.'
    );
  }
  function edit(k: Key, value: string) {
    setMessage('');
    const next = { ...editing };
    if (hex.test(value)) {
      delete next[k];
      setP(advanced ? { ...p, [k]: value } : simple(p, k, value));
    } else next[k] = value;
    setEditing(next);
  }
  function act(op: Operation, name = '') {
    if (pending) return;
    if (
      op === 'publish' &&
      !confirm(
        'رنگ‌بندی ' +
          stores[store].name +
          ' (' +
          stores[store].host +
          ') منتشر شود؟'
      )
    )
      return;
    if (op === 'delete' && !confirm('پالت «' + name + '» حذف شود؟')) return;
    if (op === 'discard' && !confirm('پیش‌نویس و تغییرات ذخیره‌نشده حذف شوند؟'))
      return;
    if (
      op === 'save' &&
      saved.some((x) => x.name === name.trim()) &&
      !confirm('پالت هم‌نام جایگزین شود؟')
    )
      return;
    setMessage('');
    start(async () => {
      try {
        const r = await writeTheme(store, data.revision, op, p, name);
        if (!r.ok) return setMessage(r.error);
        setData(r.data);
        if (op === 'discard') {
          setP(live);
          setEditing({});
        }
        if (op === 'save') setTitle('');
        setMessage(
          {
            publish: 'رنگ‌ها منتشر شدند.',
            draft: 'پیش‌نویس ذخیره شد. سایت تغییری نکرد.',
            discard: 'پیش‌نویس حذف شد.',
            save: 'پالت ذخیره شد.',
            delete: 'پالت حذف شد.',
          }[op]
        );
      } catch {
        setMessage('ذخیره انجام نشد. اتصال را بررسی کنید.');
      }
    });
  }
  const invalid = Object.keys(editing).length > 0;
  return (
    <details className="mb-6 bg-white rounded-2xl border border-gray-200">
      <summary className="cursor-pointer p-5 font-bold">
        هویت بصری و رنگ‌بندی　
        <Swatches p={live} />{' '}
        <small className="font-normal">
          {' '}
          {stores[store].name} ·{' '}
          {dirty ? 'تغییر ذخیره‌نشده' : draft ? 'پیش‌نویس' : 'منتشرشده'}
        </small>
      </summary>
      <fieldset disabled={pending} className="p-5 pt-0 min-w-0">
        <div className="grid gap-6 xl:grid-cols-2">
          <div>
            <div className="flex gap-2 flex-wrap mb-4">
              <button
                className={btn}
                disabled={invalid}
                onClick={() => setAdvanced(!advanced)}
              >
                {advanced ? 'حالت ساده' : 'حالت پیشرفته'}
              </button>
              <button className={btn} onClick={() => load(defaults[store])}>
                پیش‌فرض دامنه
              </button>
              <button className={btn} onClick={() => load(other)}>
                کپی از {stores[otherStore].name}
              </button>
            </div>
            <p className="text-xs mb-3 text-gray-600">
              {advanced
                ? 'هر رنگ را جداگانه تنظیم کنید.'
                : 'با تغییر رنگ اصلی، رنگ دکمه، متن آن، حالت اشاره و قیمت هماهنگ می‌شود.'}
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              {(advanced ? keys : keys.slice(0, 3)).map((k) => (
                <div key={k} className="border border-gray-200 rounded-xl p-3">
                  <label htmlFor={'hex-' + k} className="text-sm">
                    {labels[k]}
                  </label>
                  <div className="flex gap-2 mt-2">
                    <input
                      type="color"
                      aria-label={'انتخاب ' + labels[k]}
                      value={p[k]}
                      onChange={(e) => edit(k, e.target.value)}
                      className="cursor-pointer w-10 h-9"
                    />
                    <input
                      dir="ltr"
                      id={'hex-' + k}
                      value={editing[k] ?? p[k]}
                      aria-invalid={editing[k] !== undefined}
                      onChange={(e) => edit(k, e.target.value.trim())}
                      maxLength={7}
                      className="min-w-0 w-full border rounded-lg px-2 font-mono text-sm aria-invalid:border-red-500"
                    />
                  </div>
                </div>
              ))}
            </div>
            {invalid && (
              <p role="alert" className="text-red-700 text-sm">
                کد رنگ باید مانند #2563EB باشد.
              </p>
            )}
          </div>
          <div className="self-start xl:sticky xl:top-4">
            <Preview p={p} name={stores[store].name} />
            {!!warnings.length && (
              <div className="mt-3 bg-amber-50 rounded-xl p-3 text-xs leading-6 text-amber-900">
                <strong>
                  هشدار خوانایی · نسبت پیشنهادی برای متن معمولی ۴٫۵ به ۱
                </strong>
                {warnings.map(([a, b]) => (
                  <p key={a + b}>
                    {labels[b]} روی {labels[a]} ·{' '}
                    {contrast(p[a], p[b]).toFixed(2)} · پیشنهاد{' '}
                    <bdi>{on(p[a])}</bdi>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="border-t mt-5 pt-4 flex gap-2 flex-wrap">
          <button className={btn} onClick={() => load(defaults.WHOLESALE)}>
            طلایی صنعتی
          </button>
          <button className={btn} onClick={() => load(defaults.RETAIL)}>
            آبی و سرمه‌ای
          </button>
          <button className={btn} onClick={() => load(live)}>
            نسخه فعال
          </button>
          {draft && (
            <button className={btn} onClick={() => load(draft)}>
              بازیابی پیش‌نویس
            </button>
          )}
        </div>
        <div className="flex gap-2 flex-wrap mt-3">
          <input
            aria-label="نام پالت"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="نام پالت جدید"
            maxLength={50}
            className="border rounded-lg px-3 py-2 text-sm"
          />
          <button
            className={btn}
            disabled={invalid || !title.trim()}
            onClick={() => act('save', title)}
          >
            ذخیره پالت
          </button>
        </div>
        {saved.map((x) => (
          <div key={x.name} className="flex items-center gap-2 mt-2">
            <button className={btn} onClick={() => load(x.palette)}>
              <Swatches p={x.palette} />　{x.name}
            </button>
            <button className={btn} onClick={() => act('delete', x.name)}>
              حذف
            </button>
          </div>
        ))}
        <details className="my-4 text-sm">
          <summary className="cursor-pointer">
            تاریخچه انتشار · ۳۰ نسخه اخیر
          </summary>
          {!history.length && (
            <p className="mt-2">هنوز نسخه‌ای توسط مدیر منتشر نشده است.</p>
          )}
          {history.map((x) => (
            <div key={x.at} className="flex flex-wrap gap-3 items-center mt-3">
              <Swatches p={x.palette} />
              {x.author} ·{' '}
              {new Date(x.at).toLocaleString('fa-IR', {
                timeZone: 'Asia/Tehran',
              })}
              <button className={btn} onClick={() => load(x.palette)}>
                بازیابی در پیش‌نمایش
              </button>
            </div>
          ))}
        </details>
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          <button
            disabled={invalid || same(p, live)}
            onClick={() => act('publish')}
            className="bg-charcoal text-white rounded-lg px-4 py-2 disabled:opacity-50"
          >
            انتشار برای {stores[store].name}
          </button>
          <button
            className={btn}
            disabled={invalid}
            onClick={() => act('draft')}
          >
            ذخیره پیش‌نویس
          </button>
          {draft && (
            <button className={btn} onClick={() => act('discard')}>
              حذف پیش‌نویس
            </button>
          )}
          <span role="status" className="text-sm">
            {pending ? 'در حال ذخیره…' : message}
          </span>
        </div>
      </fieldset>
    </details>
  );
}
