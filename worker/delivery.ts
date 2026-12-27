import { courtesyPdf } from './courtesy-pdf';
import { bundleProduct, hasToolkit } from '../src/commerce-catalog';
import { toolkitReady } from './readiness';
import { epoch, hash, HttpError, PRODUCT, sign } from './core';
import type { Env } from './core';
import { brevo } from './providers';

interface Delivery {
  id: string;
  order_id: string;
  email: string;
  product: string;
  name: string;
  gift_recipient: string | null;
  gift_email: string | null;
  gift_message: string | null;
  expires_at: number;
  attempts: number;
}

const bookObject = (id: string) => 'personal-copies/v1/' + id + '.pdf';
const linkLifetime = 7 * 86400;
const retryWindow = 900;

async function ensureBook(env: Env, row: Delivery) {
  const key = bookObject(row.order_id);
  if (await env.BOOKS.head(key)) return;
  const book = env.BOOK_KEY ? await env.BOOKS.get(env.BOOK_KEY) : null;
  if (!book || book.size > 8_000_000) throw new Error('book_original_unavailable');
  const digits = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
  const serial = 'BIO-V' + new Date().getUTCFullYear().toString().slice(-2) + '-' + digits.match(/.{4}/g)!.join('-');
  const issued = await env.DB.prepare(`UPDATE orders SET
    gift_serial=CASE WHEN copy_issued_at IS NULL THEN ? ELSE gift_serial END, copy_issued_at=COALESCE(copy_issued_at,?)
    WHERE id=? AND payment_status='paid' RETURNING gift_serial`)
    .bind(serial, epoch(), row.order_id).first<{ gift_serial: string }>();
  if (!issued) throw new Error('book_unpaid');
  const bytes = await courtesyPdf(await book.arrayBuffer(), row.gift_recipient ?? row.name, issued.gift_serial,
    row.gift_recipient ? row.gift_message || 'Que esta leitura inspire novas perspectivas.' : undefined,
    row.gift_recipient ? row.name : undefined);
  await env.BOOKS.put(key, bytes, { onlyIf: { etagDoesNotMatch: '*' } });
}

export async function dispatchDelivery(env: Env) {
  if (!env.DOWNLOAD_SECRET || !env.SITE_ORIGIN || !env.BREVO_KEY || !env.BREVO_SENDER)
    return;
  const now = epoch();
  // After an uncertain provider response, reuse the same token and idempotency key
  // only within the provider's deduplication window. An administrator can resend later.
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE deliveries SET state='failed'
      WHERE state IN ('queued','sending') AND (expires_at-? <= ? OR (attempts>=4 AND available_at<=?))`,
    ).bind(linkLifetime - retryWindow, now, now),
    env.DB.prepare(`UPDATE orders SET delivery_status='failed'
      WHERE delivery_status='queued' AND EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id=orders.id AND d.state='failed')
      AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id=orders.id AND d.state IN ('queued','sending'))`),
  ]);

  const order = await env.DB.prepare(
    `SELECT id FROM orders WHERE payment_status='paid' AND delivery_status='queued'
    AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id=orders.id AND d.state IN ('queued','sending'))
    ORDER BY confirmed_at LIMIT 1`,
  ).first<{ id: string }>();
  if (order) {
    const id = crypto.randomUUID();
    const token = await sign(env.DOWNLOAD_SECRET, id);
    await env.DB.prepare(
      `INSERT OR IGNORE INTO deliveries (id,order_id,token_hash,expires_at,state,available_at)
      SELECT ?,id,?,?,'queued',? FROM orders WHERE id=? AND payment_status='paid' AND delivery_status='queued'`,
    )
      .bind(id, await hash(token), now + linkLifetime, now, order.id)
      .run();
  }

  const row = await env.DB.prepare(
    `SELECT d.id,d.order_id,d.expires_at,d.attempts,o.email,o.product,o.name,o.gift_recipient,o.gift_email,o.gift_message FROM deliveries d
    JOIN orders o ON d.order_id=o.id WHERE d.state IN ('queued','sending') AND d.available_at<=?
    AND d.attempts<4 AND o.payment_status='paid' ORDER BY d.available_at LIMIT 1`,
  )
    .bind(now)
    .first<Delivery>();
  if (!row) return;
  const lock = await env.DB.prepare(
    `UPDATE deliveries SET state='sending', attempts=attempts+1, available_at=?
    WHERE id=? AND state IN ('queued','sending') AND attempts=? AND available_at<=?`,
  )
    .bind(now + 120, row.id, row.attempts, now)
    .run();
  if (!lock.meta.changes) return;
  try {
    const token = await sign(env.DOWNLOAD_SECRET, row.id);
    const links: string[] = [];
    if (row.product === PRODUCT || row.product === bundleProduct) {
      await ensureBook(env, row);
      links.push('Livro digital: ' + new URL('/exemplar/#' + token, env.SITE_ORIGIN).href);
    }
    if (hasToolkit(row.product)) {
      if (!(await toolkitReady(env))) throw new Error('toolkit_unavailable');
      links.push('Área do Toolkit: ' + new URL('/toolkit/acesso#' + token, env.SITE_ORIGIN).href);
    }
    if (!links.length) throw new Error('unknown_product');
    const result = await brevo(env, 'smtp/email', {
      sender: { name: 'BIO-IA™', email: env.BREVO_SENDER },
      messageVersions: [{ to: [{ email: row.gift_email ?? row.email }] }],
      subject: row.gift_email ? 'Você recebeu Biologia da IA de presente' : row.product === PRODUCT ? 'Seu acesso a Biologia da IA' : 'Seu acesso à BIO-IA™',
      textContent: `${row.gift_email ? 'Você recebeu um presente.' : 'Seu pagamento foi confirmado.'} Seu acesso é válido até ${new Date(row.expires_at * 1000).toISOString()} (UTC).\n\n${links.join('\n')}\n\nPedido ${row.order_id}\n`,
      headers: { idempotencyKey: row.id },
    });
    const receipt = await result.json<{ messageId?: string; messageIds?: string[]; code?: string }>();
    if (!result.ok && receipt.code !== 'duplicate_parameter') throw new Error('email_rejected');
    await env.DB.batch([
      env.DB.prepare(
        `UPDATE deliveries SET state='sent', accepted_at=?, provider_id=?
        WHERE id=? AND state='sending' AND attempts=?`,
      ).bind(epoch(), receipt.messageId ?? receipt.messageIds?.[0] ?? null, row.id, row.attempts + 1),
      env.DB.prepare(
        `UPDATE orders SET delivery_status='sent' WHERE id=? AND payment_status='paid'
        AND EXISTS (SELECT 1 FROM deliveries WHERE id=? AND state='sent')`,
      ).bind(row.order_id, row.id),
    ]);
  } catch {
    // The persisted lease makes cron retry safely if the process is interrupted.
    console.warn('delivery_attempt_failed');
  }
}

export async function download(env: Env, token: string, email: string) {
  if (!/^[a-f0-9]{64}$/.test(token) || !env.BOOK_KEY) throw new HttpError(404, 'Link indisponível.');
  const row = await env.DB.prepare(
    `SELECT o.id, o.gift_serial FROM deliveries d JOIN orders o ON d.order_id=o.id
    WHERE token_hash=? AND expires_at>? AND state='sent' AND o.payment_status='paid' AND o.product IN (?,?) AND lower(COALESCE(o.gift_email,o.email))=? AND o.copy_issued_at IS NOT NULL`,
  )
    .bind(await hash(token), epoch(), PRODUCT, bundleProduct, email)
    .first<{ id: string; gift_serial: string }>();
  if (!row) throw new HttpError(404, 'Link inválido, revogado ou expirado.');
  const ebook = await env.BOOKS.get(bookObject(row.id));
  if (!ebook) throw new HttpError(503, 'Arquivo indisponível. Entre em contato com o suporte.');
  return new Response(ebook.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="biologia-da-ia-' + row.gift_serial + '.pdf"',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}
