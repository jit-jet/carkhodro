'use server';

import { createHash } from 'node:crypto';
import { updateTag } from 'next/cache';
import { getCurrentAdmin } from '@/src/lib/admin-session';
import { prisma } from '@/src/lib/prisma';
import { fail, ok, runMutation, type ActionResult } from '@/src/lib/result';
import { computeRetailFinal } from '@/src/lib/pricing';
import { markupWhere, parseMarkup, type MarkupScope } from '@/src/lib/retail-markup';
import { runHesabfaBackground } from '@/src/lib/hesabfa/sync';
import { pushProductsToHesabfa } from '@/src/lib/hesabfa/products';
import { tags } from './cache-tags';
import type { Prisma } from '@/generated/prisma_client';

const denied = 'ابتدا وارد حساب مدیریت شوید.';
const invalid = 'درصد باید بین صفر و ۱۰۰ و حداکثر با دو رقم اعشار باشد.';

export async function saveDefaultMarkup(input: string): Promise<ActionResult<number>> {
  if (!await getCurrentAdmin()) return fail(denied);
  return runMutation('saveDefaultMarkup', async () => {
    const defaultMarkup = parseMarkup(input);
    if (defaultMarkup === null) return fail(invalid);
    await prisma.retailPricing.upsert({
      where: { id: 1 }, create: { id: 1, defaultMarkup }, update: { defaultMarkup },
    });
    return ok(defaultMarkup);
  });
}

export async function saveCategoryDefaults(rows:{id:number;previous:number|null;input:string}[]):Promise<ActionResult> {
  if(!await getCurrentAdmin()) return fail(denied);
  return runMutation('saveCategoryDefaults',async()=>{
    if(!Array.isArray(rows)||!rows.length||new Set(rows.map(r=>r.id)).size!==rows.length) return fail('انتخاب نامعتبر است.');
    const updates=[];
    for(const row of rows){
      if(!Number.isSafeInteger(row.id)||row.id<=0||typeof row.input!=='string'||(row.previous!==null&&!Number.isFinite(row.previous)))return fail(invalid);
      const value=parseMarkup(row.input);
      if(row.input.trim() && value===null) return fail(invalid);
      updates.push(prisma.category.update({where:{id:row.id,defaultMarkup:row.previous},data:{defaultMarkup:value},select:{id:true}}));
    }
    try { await prisma.$transaction(updates); }
    catch {return fail('ذخیره انجام نشد. صفحه را تازه کنید و تنظیمات دسته‌ها را دوباره بررسی کنید.');}
    return ok(undefined);
  });
}

async function snapshot(db: Prisma.TransactionClient, where: Prisma.ProductWhereInput, pct: number) {
  const rows = await db.product.findMany({
    where, orderBy: { id: 'asc' },
    select: { id: true, markupSource:true, sku: true, name: true, wholesalePrice: true, retailPriceDiffPct: true, retailDiscountPct: true },
  });
  const changed = rows.filter(p => Number(p.retailPriceDiffPct) !== pct);
  const hash = createHash('sha256').update(JSON.stringify([pct,where]));
  for (const p of rows) hash.update(JSON.stringify([p.id,p.markupSource, p.name, p.sku, String(p.wholesalePrice), p.retailPriceDiffPct, p.retailDiscountPct]));
  return { rows, changed, token: hash.digest('hex') };
}

export type MarkupPreview = {
  token: string;
  total: number;
  count: number;
  samples: { id: string; sku: string; name: string; wholesale: number; before: number; after: number; pct: number }[];
};

export async function previewMarkup(scope: MarkupScope, input: string): Promise<ActionResult<MarkupPreview>> {
  if (!await getCurrentAdmin()) return fail(denied);
  const pct = parseMarkup(input);
  const where = markupWhere(scope);
  if (pct === null) return fail(invalid);
  if (!where) return fail('محدوده محصولات را مشخص کنید.');
  const { rows, changed, token } = await snapshot(prisma, where, pct);
  return ok({
    token, total: rows.length, count: changed.length,
    samples: rows.slice(0, 20).map(p => ({
      id: p.id, name: p.name, sku: p.sku, wholesale: Number(p.wholesalePrice),
      before: computeRetailFinal(p), after: computeRetailFinal({ ...p, retailPriceDiffPct: pct }),
      pct: Number(p.retailPriceDiffPct),
    })),
  });
}

export async function applyMarkup(scope: MarkupScope, input: string, token: string): Promise<ActionResult<number>> {
  if (!await getCurrentAdmin()) return fail(denied);
  return runMutation('applyMarkup', async () => {
    const pct = parseMarkup(input);
    const where = markupWhere(scope);
    if (pct === null) return fail(invalid);
    if (!where || !token) return fail('ابتدا پیش‌نمایش بگیرید.');
    const ids = await prisma.$transaction(async tx => {
      const current = await snapshot(tx, where, pct);
      if (current.token !== token) return null;
      const ids = current.changed.map(p => p.id);
      if (ids.length) {
        const updated = await tx.product.updateMany({
          where: { ...where, retailPriceDiffPct: { not: pct } },
          data: { retailPriceDiffPct: pct, markupSource:scope.kind==='product'?'MANUAL':'BULK' },
        });
        if (updated.count !== ids.length) throw new Error('Markup selection changed');
      }
      return ids;
    }, { isolationLevel: 'RepeatableRead', timeout: 30000 });
    if (!ids) return fail('محصولات یا قیمت‌ها تغییر کرده‌اند. دوباره پیش‌نمایش بگیرید.');
    if (ids.length) {
      updateTag(tags.products);
      runHesabfaBackground('pushProducts:markup', () => pushProductsToHesabfa(ids));
    }
    return ok(ids.length);
  });
}
