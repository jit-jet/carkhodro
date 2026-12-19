import { NextResponse } from 'next/server';
import { consumeTransfer } from '@/src/lib/login-transfer';
import { requestStore } from '@/src/lib/request-store';
import { storeOrigin } from '@/src/lib/storefront';
import { createSession } from '@/src/lib/session';

export async function POST(request: Request) {
  const store = await requestStore();
  const host = request.headers.get('host');
  const source = storeOrigin(store === 'RETAIL' ? 'WHOLESALE' : 'RETAIL', host);
  const origin = request.headers.get('origin');
  const localOrigin = store === 'RETAIL' && host?.startsWith('retail.localhost:')
    && origin === 'http://' + host.slice('retail.'.length);
  if (origin !== source && !localOrigin) return new Response(null, { status: 403 });
  const code = (await request.formData()).get('code');
  const userId = typeof code === 'string' && await consumeTransfer(store, code);
  if (userId) await createSession(userId);
  return NextResponse.redirect(storeOrigin(store, host) + (userId ? '/dashboard' : '/login'), 303);
}
