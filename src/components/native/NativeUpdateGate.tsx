'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { AppLauncher } from '@capacitor/app-launcher';

type Status = 'ready' | 'checking' | 'error' | 'required';

export default function NativeUpdateGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('ready');
  const [version, setVersion] = useState('');
  const [downloadError, setDownloadError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;
    let disposed = false;
    let checking = false;
    let required = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      if (!required) setStatus('checking');
      try {
        const [info, response] = await Promise.all([
          App.getInfo(),
          fetch('/api/native/release', { cache: 'no-store', signal: AbortSignal.timeout(15000) }),
        ]);
        if (!response.ok) throw new Error('Version check failed');
        const release = await response.json() as { build: number; version: string } | null;
        const installed = Number(info.build);
        if (!Number.isSafeInteger(installed) || installed < 1) throw new Error('Invalid installed build');
        if (release && (!Number.isSafeInteger(release.build) || release.build < 1 || typeof release.version !== 'string')) throw new Error('Invalid release');
        if (disposed) return;
        required = Boolean(release && installed < release.build);
        if (release) setVersion(release.version);
        setStatus(required ? 'required' : 'ready');
      } catch {
        if (!disposed) setStatus(required ? 'required' : 'error');
      } finally {
        checking = false;
      }
    };
    void check();
    const listener = App.addListener('appStateChange', ({ isActive }) => { if (isActive) void check(); });
    const interval = window.setInterval(() => { if (!document.hidden) void check(); }, 60000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      void listener.then((handle) => handle.remove());
    };
  }, [retry]);

  const blocked = status !== 'ready';
  return <>
    <div inert={blocked} aria-hidden={blocked || undefined} className="contents">{children}</div>
    {blocked && <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-[#FCF8F0] px-6" role="dialog" aria-modal="true" aria-labelledby="native-update-title" dir="rtl">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-lg">
        <h1 id="native-update-title" className="text-xl font-bold text-charcoal">
          {status === 'required' ? 'به‌روزرسانی الزامی است' : status === 'error' ? 'بررسی نسخه انجام نشد' : 'در حال بررسی نسخه…'}
        </h1>
        <p className="mt-4 text-sm leading-7 text-gray-600">
          {status === 'required' ? `نسخهٔ جدید کارخودرو (${version}) آماده است. برای ادامهٔ استفاده از نرم‌افزار، نسخهٔ جدید را دانلود و نصب کنید.` : status === 'error' ? 'اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.' : 'لطفاً کمی صبر کنید.'}
        </p>
        {status === 'required' && <button type="button" className="mt-6 w-full rounded-xl bg-[#D89B1F] px-4 py-3 font-bold text-black" onClick={async () => {
          setDownloadError(false);
          try {
            // Use the system browser so Android can download and install the APK.
            const result = await AppLauncher.openUrl({ url: new URL('/downloads/android', window.location.origin).href });
            if (!result.completed) setDownloadError(true);
          } catch { setDownloadError(true); }
        }}>آپدیت نسخه جدید</button>}
        {downloadError && <p role="alert" className="mt-3 text-sm text-red-600">بازکردن لینک دانلود انجام نشد. دوباره تلاش کنید.</p>}
        {status === 'error' && <button type="button" className="mt-6 rounded-xl bg-[#D89B1F] px-6 py-3 font-bold text-black" onClick={() => setRetry((value) => value + 1)}>تلاش مجدد</button>}
      </div>
    </div>}
  </>;
}
