import { zibalCallbackUrl, zibalResultOrigin } from './urls';
import { ZIBAL_GATEWAY_BASE } from './types';
import { getSystemConfig } from '@/src/lib/system-settings';

export interface ZibalConfig {
  merchant: string;
  appUrl: string;
  callbackUrl: string;
  gatewayBase: string;
}

/** Read the merchant from the server's payment settings. */
export async function getZibalConfig(): Promise<ZibalConfig> {
  const merchant = (await getSystemConfig()).zibalMerchant.trim();
  if (!merchant) throw new Error('Zibal is not configured.');
  return {
    merchant,
    appUrl: zibalResultOrigin,
    callbackUrl: zibalCallbackUrl,
    gatewayBase: ZIBAL_GATEWAY_BASE,
  };
}
