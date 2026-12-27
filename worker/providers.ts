import { isProduct, products } from '../src/commerce-catalog';
import { HttpError } from './core';
import type { Env, Order } from './core';

export interface Payment {
  id: string;
  status: string;
  billingType: string;
  value: number;
  deleted?: boolean;
  installment?: string;
  refunds?: unknown[];
}

async function provider(url: URL, headers: HeadersInit, data?: unknown) {
  return fetch(url, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(10000),
    redirect: 'manual',
  });
}

export async function asaas<T>(env: Env, path: string, data?: unknown): Promise<T> {
  const base = env.MODE === 'producao' ? 'https://api.asaas.com/v3/' : 'https://api-sandbox.asaas.com/v3/';
  const result = await provider(
    new URL(path, base),
    { access_token: env.ASAAS_KEY ?? '', 'User-Agent': 'BIO-IA Commerce' },
    data,
  );
  if (!result.ok) throw new HttpError(502, 'O pagamento está temporariamente indisponível.');
  return result.json<T>();
}

export async function checkout(env: Env, order: Order) {
  if (!isProduct(order.product)) throw new Error('Unknown checkout product');
  const product = products[order.product];
  const max = Number(env.MAX_INSTALLMENTS ?? '1');
  const installments = Number.isInteger(max) && max > 1 && max <= 21;
  const callback = (result: string) => new URL('/pedido?retorno=' + result, env.SITE_ORIGIN).href;
  const result = await asaas<{ id: string; link?: string | null }>(env, 'checkouts', {
    billingTypes: ['CREDIT_CARD'],
    chargeTypes: installments ? ['DETACHED', 'INSTALLMENT'] : ['DETACHED'],
    ...(installments ? { installment: { maxInstallmentCount: max } } : {}),
    minutesToExpire: 30,
    callback: {
      successUrl: callback('sucesso'),
      cancelUrl: callback('cancelado'),
      expiredUrl: callback('expirado'),
    },
    items: [{ name: product.name, description: product.description, quantity: 1, value: order.amount / 100 }],
    externalReference: order.id,
  });
  if (!/^[\w-]{1,100}$/.test(result.id)) throw new HttpError(502, 'Checkout inválido.');
  return { id: result.id, url: checkoutUrl(env, result.id, result.link) };
}

function checkoutUrl(env: Env, id: string, link?: string | null) {
  const host = env.MODE === 'producao' ? 'asaas.com' : 'sandbox.asaas.com';
  const fallback = new URL('/checkoutSession/show', 'https://' + host);
  fallback.searchParams.set('id', id);
  if (!link) return fallback.href;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    throw new HttpError(502, 'Checkout inválido.');
  }
  const expectedPath =
    (url.pathname === fallback.pathname && url.searchParams.get('id') === id) ||
    url.pathname === fallback.pathname + '/' + id;
  if (url.protocol !== 'https:' || url.host !== host || url.username || url.password || !expectedPath) {
    throw new HttpError(502, 'Checkout inválido.');
  }
  const verified = new URL(url.pathname, fallback.origin);
  if (url.pathname === fallback.pathname) verified.searchParams.set('id', id);
  return verified.href;
}

export async function brevo(env: Env, path: string, data: unknown) {
  return provider(new URL(path, 'https://api.brevo.com/v3/'), { 'api-key': env.BREVO_KEY ?? '' }, data);
}
