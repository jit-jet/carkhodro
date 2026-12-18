export type AndroidRelease = { build: number; version: string };

/** Invalid responses must never be treated as permission to use an old app. */
export function requiredAndroidUpdate(installedBuild: string, value: unknown): AndroidRelease | null {
  const installed = Number(installedBuild);
  if (!Number.isSafeInteger(installed) || installed < 1) throw new Error('Invalid installed build');
  if (value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid release');
  const release = value as Partial<AndroidRelease>;
  if (!Number.isSafeInteger(release.build) || release.build! < 1 || typeof release.version !== 'string' || !release.version.trim()) {
    throw new Error('Invalid release');
  }
  return installed < release.build! ? { build: release.build!, version: release.version } : null;
}
