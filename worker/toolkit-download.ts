import { hasToolkit } from '../src/commerce-catalog';
import { body, epoch, hash, HttpError, json, rateLimit } from './core';
import type { Env } from './core';
import { workbook } from '../src/toolkit/caderno';

export const toolkitPrefix = 'toolkit/word/v1/';

export async function toolkitDownload(request: Request, env: Env) {
  const input = await body(request);
  const model = workbook.find(([id]) => id === input.model);
  const token = input.token ?? sessionToken(request);
  if (!model) throw unavailable();
  await rateLimit(request, env, 'toolkit-download', 45);
  await authorizeToolkit(env, token);
  const filename = model[0] + '.docx';
  const file = await env.BOOKS.get(toolkitPrefix + filename);
  if (!file) throw new HttpError(503, 'Modelo temporariamente indisponível.');
  return new Response(file.body, { headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'Content-Disposition': 'attachment; filename="bio-ia-' + filename + '"',
    'Cache-Control': 'private, no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  } });
}


const sessionName = '__Host-bio-toolkit';
const unavailable = () => new HttpError(404, 'Modelo ou acesso indisponível.');

function sessionToken(request: Request) {
  return request.headers.get('Cookie')?.split(';').map(item => item.trim())
    .find(item => item.startsWith(sessionName + '='))?.slice(sessionName.length + 1);
}

async function authorizeToolkit(env: Env, token: unknown) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw unavailable();
  const row = await env.DB.prepare(
    `SELECT o.id, o.product, d.expires_at FROM deliveries d JOIN orders o ON d.order_id=o.id
     WHERE d.token_hash=? AND d.expires_at>? AND d.state='sent' AND o.payment_status='paid'`,
  ).bind(await hash(token), epoch()).first<{ id: string; product: string; expires_at: number }>();
  if (!row || !hasToolkit(row.product)) throw unavailable();
  return row;
}

export async function toolkitSession(request: Request, env: Env, logout = false) {
  if (request.method === 'GET') {
    const order = await authorizeToolkit(env, sessionToken(request));
    return json({ workspace: order.id });
  }
  let value = '';
  let duration = 0;
  if (!logout) {
    await rateLimit(request, env, 'toolkit-session', 20);
    const { token } = await body(request);
    const row = await authorizeToolkit(env, token);
    value = String(token);
    duration = Math.max(0, row.expires_at - epoch());
  }
  const response = json({ ok: true });
  response.headers.set('Set-Cookie', sessionName + '=' + value +
    '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + duration);
  return response;
}
