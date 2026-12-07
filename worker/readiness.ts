import { settings } from './core';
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

export async function purchasableOffer(env: Env) {
  const offer = settings(env);
  if ((!offer.pix && !offer.card) || (await bookReady(env))) return offer;
  return { ...offer, amount: null, termsVersion: undefined, pix: false, card: false };
}

export async function readiness(env: Env) {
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
  return {
    sandbox: configured.sandbox,
    salesEnabled: env.SALES_ENABLED === 'true',
    database,
    book,
    pixConfigured: configured.pix,
    cardConfigured: configured.card,
    interestConfigured: configured.interest,
  };
}
