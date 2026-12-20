'use server';

import { updateTag } from 'next/cache';
import { prisma } from '@/src/lib/prisma';
import { getCurrentAdmin } from '@/src/lib/admin-session';
import { stores, type Store } from '@/src/lib/storefront';
import {
  change,
  valid,
  type Operation,
  type Palette,
} from '@/src/lib/store-theme';
import { readTheme, themeTag } from '@/src/lib/store-theme-server';
import { fail, ok, runMutation } from '@/src/lib/result';

export async function writeTheme(
  store: Store,
  revision: number,
  op: Operation,
  palette: Palette,
  title: string
) {
  return runMutation<Awaited<ReturnType<typeof readTheme>>>(
    'writeTheme',
    async () => {
      const admin = await getCurrentAdmin();
      if (!admin || (store !== 'WHOLESALE' && store !== 'RETAIL'))
        return fail('دسترسی مجاز نیست.');
      if (
        !valid(palette) ||
        typeof title !== 'string' ||
        !['save', 'delete', 'draft', 'discard', 'publish'].includes(op)
      )
        return fail('اطلاعات رنگ‌بندی معتبر نیست.');
      const name = title.trim();
      const current = await readTheme(store);
      const conflict =
        'مدیر دیگری تنظیمات را تغییر داده است. صفحه را دوباره بارگذاری کنید.';
      if (revision !== current.revision) return fail(conflict);
      if (op === 'save' || op === 'delete') {
        if (!name || name.length > 50)
          return fail('نام پالت باید بین ۱ و ۵۰ نویسه باشد.');
        if (
          op === 'save' &&
          current.state.saved.length >= 20 &&
          !current.state.saved.some((x) => x.name === name)
        )
          return fail('ظرفیت ۲۰ پالت تکمیل شده است.');
      }
      const state = change(
        current.state,
        op,
        palette,
        name,
        [admin.firstName, admin.lastName].join(' ').trim() || 'مدیر',
        admin.id,
        new Date().toISOString()
      );
      const storeId = stores[store].id;
      const result =
        revision === 0
          ? await prisma.storeTheme.createMany({
              data: [{ storeId, revision: 1, state }],
              skipDuplicates: true,
            })
          : await prisma.storeTheme.updateMany({
              where: { storeId, revision },
              data: { revision: revision + 1, state },
            });
      if (!result.count) return fail(conflict);
      if (op === 'publish') updateTag(themeTag(store));
      return ok({ state, revision: revision + 1 });
    }
  );
}
