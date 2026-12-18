import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

export const RELEASE_DIRECTORY = path.join(process.cwd(), 'android/app/build/outputs/apk/release');

export function parseAndroidRelease(metadata: unknown): { build: number; version: string } {
  const data = metadata as { elements?: { outputFile?: string; versionCode?: number; versionName?: string }[] };
  const entry = data?.elements?.find((item) => item.outputFile === 'app-release.apk');
  if (!entry || !Number.isSafeInteger(entry.versionCode) || entry.versionCode! < 1 || typeof entry.versionName !== 'string' || !entry.versionName.trim()) {
    throw new Error('Invalid Android release metadata');
  }
  return { build: entry.versionCode!, version: entry.versionName };
}

export async function getAndroidRelease() {
  // Only announce a release that is actually available from the download route.
  try {
    await access(path.join(RELEASE_DIRECTORY, 'app-release.apk'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  return parseAndroidRelease(JSON.parse(await readFile(path.join(RELEASE_DIRECTORY, 'output-metadata.json'), 'utf8')));
}
