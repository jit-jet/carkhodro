import { prisma } from './prisma';

export async function defaultRetailMarkup() {
  const settings = await prisma.retailPricing.findUnique({ where: { id: 1 } });
  return Number(settings?.defaultMarkup ?? 25);
}
