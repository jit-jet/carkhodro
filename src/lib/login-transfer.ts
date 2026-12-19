import { createHash, randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import type { User } from '@/generated/prisma_client';
import { prisma } from './prisma';
import { accountStore, storeOrigin, type Store } from './storefront';
import { requestStore } from './request-store';

function transferKey(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

export async function issueTransfer(user: Pick<User, 'id' | 'role'>) {
  const target = accountStore(user.role);
  if (target === await requestStore()) return;
  const code = randomBytes(32).toString('hex');
  const data = { target, digest: transferKey(code), expiresAt: new Date(Date.now() + 60_000) };
  await prisma.loginTransfer.upsert({
    where: { userId: user.id },
    create: { userId: user.id, ...data },
    update: data,
  });
  const host = (await headers()).get('host');
  const origin = storeOrigin(target, host);
  return { action: origin + '/api/auth/transfer', code };
}

export async function consumeTransfer(store: Store, code: string) {
  if (!/^[a-f0-9]{64}$/.test(code)) return null;
  const digest = transferKey(code);
  const ticket = await prisma.loginTransfer.findUnique({ where: { digest }, include: { user: true } });
  if (!ticket || !ticket.user.isActive || accountStore(ticket.user.role) !== store) return null;
  const consumed = await prisma.loginTransfer.deleteMany({
    where: { digest, target: store, expiresAt: { gt: new Date() } },
  });
  return consumed.count === 1 ? ticket.userId : null;
}
