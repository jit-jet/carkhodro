import type { Prisma } from '@/generated/prisma_client';
import { buildAdminProductWhere } from './admin-product-where';

export type MarkupScope = {
  kind: 'all' | 'category' | 'brand' | 'car' | 'search' | 'product';
  value: string;
  automaticOnly?: boolean;
};

export function parseMarkup(input: string): number | null {
  if (typeof input !== 'string') return null;
  const text = input.trim().replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) % 16)).replace('٫', '.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text) || Number(text) > 100) return null;
  return Number(text);
}

export function markupWhere(scope: MarkupScope): Prisma.ProductWhereInput | null {
  if (!scope || typeof scope.value !== 'string') return null;
  const value = scope.value.trim();
  if(scope.automaticOnly!==undefined && (typeof scope.automaticOnly!=='boolean'||scope.kind!=='category')) return null;
  if (scope.kind === 'all') return scope.value === '' ? {} : null;
  if (!value || value.length > 150) return null;
  if (scope.kind === 'product') return { id: value };
  if (scope.kind === 'search') {
    // Treat SQL pattern characters literally, so a search cannot accidentally select everything.
    return buildAdminProductWhere({ search: value.replace(/[\\%_]/g, '\\$&') });
  }
  const id = Number(value);
  if (!/^[1-9]\d*$/.test(value) || id > 2147483647) return null;
  switch (scope.kind) {
    case 'category': return scope.automaticOnly ? {categoryId:id,markupSource:{in:['GENERAL','CATEGORY']}} : buildAdminProductWhere({ categoryId: id });
    case 'brand': return buildAdminProductWhere({ partsBrandId: id });
    case 'car': return buildAdminProductWhere({ carModelId: id });
    default: return null;
  }
}
