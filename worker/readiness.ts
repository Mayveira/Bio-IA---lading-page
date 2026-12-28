import { bookProduct, hasBook, hasToolkit } from '../src/commerce-catalog';
import type { Product } from '../src/commerce-catalog';
import { toolkitPrefix } from './toolkit-download';
import { workbook } from '../src/toolkit/caderno';
import { epoch, settings } from './core';
import type { Env } from './core';

async function bookReady(env: Env) {
  if (!env.BOOK_KEY) return false;
  try {
    const book = await env.BOOKS.head(env.BOOK_KEY);
    return !!book && book.size > 0;
  } catch {
    return false;
  }
}

function publicationMatches(request: Request, header: string, expected?: string) {
  return !!expected && /^[a-f0-9]{64}$/.test(expected) && request.headers.get(header) === expected;
}

export function publishedPolicies(request: Request, env: Env) {
  return {
    terms: publicationMatches(request, 'X-Bio-Policy-Terms', env.TERMS_VERSION),
    privacy: publicationMatches(request, 'X-Bio-Policy-Privacy', env.PRIVACY_VERSION),
  };
}

export async function toolkitReady(env: Env) {
  try {
    const files = await Promise.all(workbook.map(([id]) => env.BOOKS.head(toolkitPrefix + id + '.docx')));
    return files.every(file => !!file && file.size > 0);
  } catch {
    return false;
  }
}

export async function purchasableOffer(request: Request, env: Env, product: Product = bookProduct) {
  const offer = settings(env, undefined, product);
  const policies = publishedPolicies(request, env);
  const policiesReady = env.MODE !== 'producao' || (policies.terms && policies.privacy);
  const interest = offer.interest && (env.MODE !== 'producao' || policies.privacy);
  if (policiesReady && (offer.pix || offer.card) &&
      (!hasBook(product) || await bookReady(env)) && (!hasToolkit(product) || await toolkitReady(env))) {
    return { ...offer, interest };
  }
  return { ...offer, amount: null, termsVersion: undefined, pix: false, card: false, interest };
}

export async function readiness(request: Request, env: Env) {
  const configured = settings(env, true);
  const databaseReady = async () => {
    try {
      const row = await env.DB.prepare(
        `SELECT COUNT(*) AS tables FROM sqlite_schema WHERE type='table'
        AND name IN ('orders', 'deliveries', 'events', 'admin_audit', 'interests', 'rate_limits')`,
      ).first<{ tables: number }>();
      return row?.tables === 6;
    } catch {
      return false;
    }
  };
  const [book, database] = await Promise.all([bookReady(env), databaseReady()]);
  const overdue = database
    ? await env.DB.prepare(
        `SELECT COUNT(*) AS total FROM orders WHERE payment_status='paid'
        AND (delivery_status='failed' OR (delivery_status='queued' AND confirmed_at<=?))`,
      )
        .bind(epoch() - 15 * 60)
        .first<{ total: number }>()
    : null;
  return {
    sandbox: configured.sandbox,
    salesEnabled: env.SALES_ENABLED === 'true',
    database,
    book,
    overdueDeliveries: overdue?.total ?? null,
    policies: publishedPolicies(request, env),
    pixEnabled: env.PIX_ENABLED === 'true',
    cardEnabled: env.CARD_ENABLED === 'true',
    pixConfigured: configured.pix,
    cardConfigured: configured.card,
    interestConfigured: configured.interest,
  };
}
