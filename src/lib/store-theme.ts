import type { Store } from './storefront';

export const labels = {
  primary: 'رنگ اصلی',
  secondary: 'رنگ مکمل',
  page: 'پس‌زمینه صفحه',
  button: 'دکمه اصلی',
  ink: 'متن دکمه',
  hover: 'دکمه هنگام اشاره',
  header: 'هدر',
  footer: 'فوتر',
  text: 'متن اصلی',
  muted: 'متن فرعی',
  card: 'کارت محصول',
  price: 'قیمت',
  discount: 'نشان تخفیف',
  border: 'خطوط جداکننده',
  mobile: 'منوی موبایل',
};
export type Key = keyof typeof labels;
export type Palette = Record<Key, string>;
export const keys = Object.keys(labels) as Key[];
export const defaults: Record<Store, Palette> = {
  WHOLESALE: {
    primary: '#F4C232',
    secondary: '#4A4A4A',
    page: '#F0F0F0',
    button: '#F4C232',
    ink: '#4A4A4A',
    hover: '#D89B1F',
    header: '#FFFFFF',
    footer: '#4A4A4A',
    text: '#4A4A4A',
    muted: '#6B7280',
    card: '#FFFFFF',
    price: '#D89B1F',
    discount: '#EF4444',
    border: '#E5E7EB',
    mobile: '#FFFFFF',
  },
  RETAIL: {
    primary: '#2563EB',
    secondary: '#0F172A',
    page: '#F8FAFC',
    button: '#2563EB',
    ink: '#FFFFFF',
    hover: '#1D4ED8',
    header: '#FFFFFF',
    footer: '#0F172A',
    text: '#0F172A',
    muted: '#475569',
    card: '#FFFFFF',
    price: '#1D4ED8',
    discount: '#DC2626',
    border: '#E2E8F0',
    mobile: '#FFFFFF',
  },
};
export const hex = /^#[0-9a-f]{6}$/i;
export function valid(p: unknown): p is Palette {
  if (!p || typeof p !== 'object' || Object.keys(p).length !== keys.length)
    return false;
  return keys.every(
    (k) => typeof (p as Palette)[k] === 'string' && hex.test((p as Palette)[k])
  );
}
export function same(a: Palette, b: Palette) {
  return keys.every((k) => a[k].toUpperCase() === b[k].toUpperCase());
}
function rgb(c: string) {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
}
function luminance(c: string) {
  const values = rgb(c)
    .map((n) => n / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}
export function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function on(bg: string) {
  return contrast(bg, '#FFFFFF') >= contrast(bg, '#000000')
    ? '#FFFFFF'
    : '#000000';
}
export function simple(p: Palette, k: Key, v: string): Palette {
  const next = { ...p, [k]: v };
  if (k === 'secondary')
    return {
      ...next,
      footer: v,
      text: contrast(v, p.page) >= 4.5 ? v : on(p.page),
    };
  if (k === 'page')
    return { ...next, text: contrast(p.text, v) >= 4.5 ? p.text : on(v) };
  if (k !== 'primary') return next;
  const ink = on(v);
  const hover =
    '#' +
    rgb(v)
      .map((n) =>
        Math.round(ink === '#FFFFFF' ? n * 0.82 : n + (255 - n) * 0.22)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase();
  return {
    ...next,
    button: v,
    ink,
    hover,
    price: contrast(v, p.card) >= 4.5 ? v : on(p.card),
  };
}
export type Snapshot = {
  palette: Palette;
  at: string;
  author: string;
  authorId: string;
};
export type State = {
  live: Palette;
  draft: Palette | null;
  saved: { name: string; palette: Palette }[];
  history: Snapshot[];
};
export function initial(store: Store): State {
  return { live: defaults[store], draft: null, saved: [], history: [] };
}
export type Operation = 'draft' | 'publish' | 'save' | 'delete' | 'discard';
export function change(
  state: State,
  op: Operation,
  palette: Palette,
  name: string,
  author: string,
  authorId: string,
  at: string
): State {
  switch (op) {
    case 'publish':
      return {
        ...state,
        live: palette,
        draft: null,
        history: [{ palette, author, authorId, at }, ...state.history].slice(
          0,
          30
        ),
      };
    case 'draft':
      return { ...state, draft: palette };
    case 'discard':
      return { ...state, draft: null };
    case 'save':
      return {
        ...state,
        saved: [
          { name, palette },
          ...state.saved.filter((x) => x.name !== name),
        ],
      };
    case 'delete':
      return { ...state, saved: state.saved.filter((x) => x.name !== name) };
    default:
      throw new Error('Invalid operation');
  }
}
export function variables(p: Palette) {
  return {
    '--color-accent': p.primary,
    '--color-accent-dark': p.hover,
    '--color-charcoal': p.text,
    '--color-silver-light': p.page,
    '--color-dark-bg': p.secondary,
    '--color-gray-500': p.muted,
    '--color-gray-200': p.border,
    '--hero-highlight':
      contrast(p.primary, p.secondary) >= 4.5 ? p.primary : on(p.secondary),
    '--footer-highlight':
      contrast(p.primary, p.footer) >= 4.5 ? p.primary : on(p.footer),
    '--nav-ink': on(p.primary),
    '--footer-ink': on(p.footer),
    '--secondary-ink': on(p.secondary),
    '--discount-ink': on(p.discount),
    '--mobile-ink': on(p.mobile),
    ...Object.fromEntries(keys.map((k) => ['--shop-' + k, p[k]])),
  };
}
