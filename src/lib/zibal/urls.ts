import { storeOrigin } from '../storefront';

// The shared merchant is registered for carkhodro.com. A callback is a
// server verification endpoint, whereas the customer's session is on retail.
export const zibalCallbackUrl = storeOrigin('WHOLESALE') + '/api/payment/zibal/callback';
export const zibalResultOrigin = storeOrigin('RETAIL');
