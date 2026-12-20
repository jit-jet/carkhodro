import type { MarkupSource } from '@/generated/prisma_client';

export type Defaults = { general: number; categories: Record<number, number> };
export const sourceLabels: Record<MarkupSource, string> = {
  LEGACY: 'قدیمی و محفوظ',
  MANUAL: 'دستی',
  BULK: 'تغییر گروهی',
  GENERAL: 'پیش‌فرض عمومی',
  CATEGORY: 'پیش‌فرض دسته‌بندی',
};
export function automatic(source: MarkupSource) {
  return source === 'GENERAL' || source === 'CATEGORY';
}
export function resolveMarkup(
  defaults: Defaults,
  categoryId: number,
  manual?: number
) {
  const category = defaults.categories[categoryId];
  const markupSource: MarkupSource =
    manual !== undefined
      ? 'MANUAL'
      : category !== undefined
      ? 'CATEGORY'
      : 'GENERAL';
  return {
    retailPriceDiffPct: manual ?? category ?? defaults.general,
    markupSource,
  };
}
export function editorMarkup(
  defaults: Defaults,
  categoryId: number,
  existing?: {
    categoryId: number;
    markupSource: MarkupSource;
    retailPriceDiffPct: number;
  }
) {
  if (
    existing &&
    (existing.categoryId === categoryId || !automatic(existing.markupSource))
  )
    return existing;
  return resolveMarkup(defaults, categoryId);
}
