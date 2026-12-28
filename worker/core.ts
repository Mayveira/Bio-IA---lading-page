import { bookProduct, hasBook, hasToolkit, products } from '../src/commerce-catalog';
import type { Product } from '../src/commerce-catalog';
import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface Env {
  DB: D1Database;
  BOOKS: R2Bucket;
  MODE?: string;
  INTELLIGENCE_PREVIEW?: string;
  INTELLIGENCE_OPENAI_KEY?: string;
  ACADEMY_VIDEO_KEY?: string;
  SALES_ENABLED?: string;
  TOOLKIT_SALES_ENABLED?: string;
  GIFT_SALES_ENABLED?: string;
  TURNSTILE_SECRET?: string;
  DISCOVER_METRICS_ENABLED?: string;
  PIX_ENABLED?: string;
  CARD_ENABLED?: string;
  PRICE_CENTS?: string;
  TERMS_VERSION?: string;
  PRIVACY_VERSION?: string;
  SITE_ORIGIN?: string;
  MAX_INSTALLMENTS?: string;
  PIX_RECEIVER_NAME?: string;
  PIX_RECEIVER_CITY?: string;
  ASAAS_KEY?: string;
  ASAAS_WEBHOOK_TOKEN?: string;
  BREVO_KEY?: string;
  BREVO_SENDER?: string;
  BREVO_LIST?: string;
  BREVO_DISCOVER_LIST?: string;
  DISCOVER_REPORTS_ENABLED?: string;
  DISCOVER_TEST_EMAIL?: string;
  DISCOVER_OWNER_EMAIL?: string;
  BREVO_DISCOVER_WEBHOOK_SECRET?: string;
  DISCOVER_PHONE_REQUIRED?: string;
  BREVO_SMS_SENDER?: string;
  BOOK_KEY?: string;
  DOWNLOAD_SECRET?: string;
  ACCESS_TEAM?: string;
  ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
  COURTESY_OWNER_EMAIL?: string;
  CHRISTMAS_BOOK_KEY?: string;
  LOCAL_ADMIN_TOKEN?: string;
  RATE_SECRET?: string;
}

export interface Order {
  id: string;
  name: string;
  email: string;
  product: string;
  beneficiary: string | null;
  gift_recipient: string | null;
  gift_email: string | null;
  gift_message: string | null;
  gift_serial: string | null;
  amount: number;
  method: 'pix' | 'card';
  checkout_id: string | null;
  checkout_url: string | null;
  payment_status: 'pending' | 'paid' | 'canceled' | 'refunded' | 'disputed';
  delivery_status: string;
  created_at: number;
  confirmed_at: number | null;
  revision: number;
}

export const PRODUCT = bookProduct;
export const PIX_KEY = 'Maygp.edu@gmail.com';
export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const money = (cents: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
export const epoch = () => Math.floor(Date.now() / 1000);
export const validEmail = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
    },
  });
}

export async function body(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new HttpError(415, 'Formato de dados inválido.');
  }
  const text = await readBody(request, 65536);
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'Dados inválidos.');
  }
}

export async function readBody(request: Pick<Request, 'body'>, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'Dados inválidos.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new HttpError(413, 'Dados acima do limite.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}

const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
export const hash = async (value: string) =>
  hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
export async function sign(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}
export async function equalSecret(expected: string | undefined, actual: string | null) {
  if (!expected || expected.length < 32 || !actual || actual.length > 4096) return false;
  const [a, b] = await Promise.all([hash(expected), hash(actual)]);
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

export function sameOrigin(request: Request, env: Env) {
  const origin = new URL(request.url).origin;
  if (
    (!env.SITE_ORIGIN && env.MODE !== 'local') ||
    (env.SITE_ORIGIN && origin !== env.SITE_ORIGIN) ||
    request.headers.get('origin') !== origin
  ) {
    throw new HttpError(403, 'Origem inválida.');
  }
}

export async function rateLimit(request: Request, env: Env, scope: string, limit: number, partition: 'network' | 'scope' = 'network') {
  if (!env.RATE_SECRET || env.RATE_SECRET.length < 32) throw new HttpError(503, 'Serviço indisponível.');
  const window = Math.floor(epoch() / 600);
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const bucket = partition === 'network' ? `${scope}:${window}:${ip}` : `${scope}:${window}`;
  const key = await sign(env.RATE_SECRET, bucket);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits`,
  )
    .bind(key, (window + 1) * 600)
    .first<{ hits: number }>();
  if (!row || row.hits > limit) throw new HttpError(429, 'Aguarde alguns minutos antes de tentar novamente.');
}

const issuers = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
export async function adminIdentity(request: Request, env: Env) {
  if (
    env.MODE === 'local' &&
    (await equalSecret(
      env.LOCAL_ADMIN_TOKEN,
      request.headers.get('authorization')?.replace(/^Bearer /, '') ?? null,
    ))
  ) {
    return { subject: 'local-admin', email: undefined };
  }
  const assertion = request.headers.get('cf-access-jwt-assertion');
  if (
    !assertion ||
    !env.ACCESS_TEAM ||
    !env.ACCESS_AUD ||
    !env.ADMIN_EMAILS ||
    !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM)
  ) {
    throw new HttpError(401, 'Autenticação administrativa necessária.');
  }
  const issuer = 'https://' + env.ACCESS_TEAM;
  if (!issuers.has(issuer)) issuers.set(issuer, createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer)));
  try {
    const { payload } = await jwtVerify(assertion, issuers.get(issuer)!, {
      issuer,
      audience: env.ACCESS_AUD,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'iat', 'sub'],
    });
    if (
      typeof payload.email === 'string' &&
      env.ADMIN_EMAILS.split(',').some(
        (email) => email.trim().toLowerCase() === String(payload.email).toLowerCase(),
      )
    ) {
      return { subject: payload.sub!, email: payload.email };
    }
  } catch {
    throw new HttpError(401, 'Autenticação administrativa inválida.');
  }
  throw new HttpError(403, 'Acesso administrativo não autorizado.');
}

export async function admin(request: Request, env: Env) {
  return (await adminIdentity(request, env)).subject;
}

function validOrigin(env: Env) {
  try {
    const url = new URL(env.SITE_ORIGIN ?? '');
    return (
      url.origin === env.SITE_ORIGIN &&
      (url.protocol === 'https:' ||
        (env.MODE === 'local' &&
          url.protocol === 'http:' &&
          ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    );
  } catch {
    return false;
  }
}

export function settings(env: Env, salesEnabled = env.SALES_ENABLED === 'true', product: Product = PRODUCT) {
  const amount = product === PRODUCT && env.PRICE_CENTS !== undefined ? Number(env.PRICE_CENTS) : products[product].amount;
  const publicConfigured = validOrigin(env) && (env.RATE_SECRET?.length ?? 0) >= 32;
  const configured =
    salesEnabled &&
    (!hasToolkit(product) || env.TOOLKIT_SALES_ENABLED === 'true') &&
    publicConfigured &&
    !!env.TERMS_VERSION &&
    !!env.PRIVACY_VERSION &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    amount <= 10000000 &&
    (!hasBook(product) || !!env.BOOK_KEY) &&
    !!env.DOWNLOAD_SECRET &&
    env.DOWNLOAD_SECRET.length >= 32 &&
    !!env.BREVO_KEY &&
    validEmail(env.BREVO_SENDER);
  const adminConfigured =
    env.MODE === 'local'
      ? (env.LOCAL_ADMIN_TOKEN?.length ?? 0) >= 32
      : /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM ?? '') &&
        !!env.ACCESS_AUD &&
        (env.ADMIN_EMAILS?.split(',').some((email) => validEmail(email.trim())) ?? false);
  return {
    amount: configured ? amount : null,
    termsVersion: configured ? env.TERMS_VERSION : undefined,
    privacyVersion: env.PRIVACY_VERSION,
    pix: configured && env.PIX_ENABLED === 'true' && adminConfigured,
    card:
      configured &&
      env.CARD_ENABLED === 'true' &&
      !!env.ASAAS_KEY &&
      (env.ASAAS_WEBHOOK_TOKEN?.length ?? 0) >= 32,
    interest:
      publicConfigured &&
      !!env.BREVO_KEY &&
      Number.isSafeInteger(Number(env.BREVO_LIST)) &&
      Number(env.BREVO_LIST) > 0 &&
      !!env.PRIVACY_VERSION,
    sandbox: env.MODE !== 'producao',
  };
}
