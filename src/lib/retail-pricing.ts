import type { Defaults } from './category-markup';
import { prisma } from './prisma';

export async function defaultRetailMarkup() {
  const settings = await prisma.retailPricing.findUnique({ where: { id: 1 } });
  return Number(settings?.defaultMarkup ?? 25);
}

export async function markupDefaults(): Promise<Defaults> {
  const [general, rows] = await Promise.all([
    defaultRetailMarkup(),
    prisma.category.findMany({
      where: { defaultMarkup: { not: null } },
      select: { id: true, defaultMarkup: true },
    }),
  ]);
  return {
    general,
    categories: Object.fromEntries(
      rows.map((c) => [c.id, Number(c.defaultMarkup)])
    ),
  };
}
