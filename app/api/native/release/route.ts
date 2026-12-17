import { getAndroidRelease } from '@/src/lib/android-release';

export async function GET() {
  try {
    return Response.json(await getAndroidRelease(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[native-release]', error);
    return Response.json({ error: 'Release information unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
