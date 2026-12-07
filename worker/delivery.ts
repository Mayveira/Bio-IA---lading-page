import { epoch, hash, HttpError, sign } from './core';
import type { Env } from './core';
import { brevo } from './providers';

interface Delivery {
  id: string;
  order_id: string;
  email: string;
  expires_at: number;
  attempts: number;
}

export async function dispatchDelivery(env: Env) {
  if (!env.DOWNLOAD_SECRET || !env.SITE_ORIGIN || !env.BOOK_KEY || !env.BREVO_KEY || !env.BREVO_SENDER)
    return;
  const now = epoch();
  // After an uncertain provider response, reuse the same token and idempotency key
  // only within the provider's deduplication window. An administrator can resend later.
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE deliveries SET state='failed'
      WHERE state IN ('queued','sending') AND (expires_at-85500 <= ? OR (attempts>=4 AND available_at<=?))`,
    ).bind(now, now),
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
      .bind(id, await hash(token), now + 86400, now, order.id)
      .run();
  }

  const row = await env.DB.prepare(
    `SELECT d.id,d.order_id,d.expires_at,d.attempts,o.email FROM deliveries d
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
    if (!(await env.BOOKS.head(env.BOOK_KEY))) throw new Error('book_unavailable');
    const url = new URL('/api/download/' + (await sign(env.DOWNLOAD_SECRET, row.id)), env.SITE_ORIGIN);
    const result = await brevo(env, 'smtp/email', {
      sender: { name: 'BIO-IA™', email: env.BREVO_SENDER },
      messageVersions: [{ to: [{ email: row.email }] }],
      subject: 'Seu acesso a Biologia da IA',
      textContent: `Seu pagamento foi confirmado. Baixe Biologia da IA pelo link individual abaixo, válido até ${new Date(row.expires_at * 1000).toISOString()} (UTC).\n\n${url.href}\n\nPedido ${row.order_id}\n`,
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

export async function download(env: Env, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token) || !env.BOOK_KEY) throw new HttpError(404, 'Link indisponível.');
  const row = await env.DB.prepare(
    `SELECT d.id FROM deliveries d JOIN orders o ON d.order_id=o.id
    WHERE token_hash=? AND expires_at>? AND state='sent' AND o.payment_status='paid'`,
  )
    .bind(await hash(token), epoch())
    .first();
  if (!row) throw new HttpError(404, 'Link inválido, revogado ou expirado.');
  const ebook = await env.BOOKS.get(env.BOOK_KEY);
  if (!ebook) throw new HttpError(503, 'Arquivo indisponível. Entre em contato com o suporte.');
  return new Response(ebook.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="biologia-da-ia.pdf"',
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    },
  });
}
