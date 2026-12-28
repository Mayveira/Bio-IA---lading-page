import { christmasInvite, courtesyAdmin, requireCourtesyOwner } from './courtesy';
import { adminIdentity, body, epoch, HttpError, json, sameOrigin, uuid } from './core';
import { adminDiscoveryReports, discoverMetrics, listDiscoverLeads } from './discover';
import { canAdministerDiscovery } from './discovery-access';
import { readiness } from './readiness';
import type { Env, Order } from './core';

export async function adminRoute(request: Request, env: Env, url: URL) {
  const identity = await adminIdentity(request, env);
  const actor = identity.subject;
  if (request.method === 'POST' && url.pathname === '/api/admin/cortesia/convites-natal')
    return christmasInvite(request, env, identity);
  if (/^\/api\/admin\/cortesia\/exemplares(?:\/|$)/.test(url.pathname)) return courtesyAdmin(request, env, url, identity);
  const courtesy = request.method === 'GET' ? {
    '/api/admin/cortesia/': ['admin/cortesia/index.html', 'text/html; charset=utf-8'],
    '/api/admin/cortesia/dedicatoria.jpg': ['admin/cortesia/dedicatoria.jpg', 'image/jpeg'],
  }[url.pathname] : undefined;
  if (courtesy) {
    requireCourtesyOwner(env, identity.email);
    const file = await env.BOOKS.get(courtesy[0]);
    if (!file) throw new HttpError(404, 'Material indisponível.');
    return new Response(file.body, { headers: {
      'Content-Type': courtesy[1],
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    } });
  }
  if (request.method === 'GET' && [
    '/api/admin/discover/access', '/api/admin/discover/leads', '/api/admin/discover/reports',
    '/api/admin/discover/reports.csv', '/api/admin/discover/metrics',
  ].includes(url.pathname)) {
    if (!canAdministerDiscovery(identity.email)) throw new HttpError(403, 'Acesso restrito.');
    if (url.pathname.endsWith('/access')) return json({ ok: true });
    if (url.pathname.endsWith('/leads')) return listDiscoverLeads(url, env);
    if (url.pathname.endsWith('/metrics')) return discoverMetrics(env);
    return adminDiscoveryReports(url, env);
  }
  if (request.method === 'GET' && url.pathname === '/api/admin/readiness')
    return json(await readiness(request, env));
  if (request.method === 'GET' && url.pathname === '/api/admin/orders') {
    const page = Number(url.searchParams.get('page') ?? '0');
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new HttpError(400, 'Página inválida.');
    const id = url.searchParams.get('id');
    const serial = url.searchParams.get('serie')?.trim().toUpperCase();
    if (serial && !/^BIO-V?\d{2}(?:-[0-9A-F]{4}){3}$/.test(serial)) throw new HttpError(400, 'Número de série inválido.');
    if (id && !uuid.test(id)) throw new HttpError(400, 'Código do pedido inválido.');
    const columns =
      'id,name,email,product,amount,method,checkout_id,payment_status,delivery_status,created_at,confirmed_at,gift_recipient,gift_email,gift_serial,copy_issued_at,beneficiary';
    const query = id
      ? env.DB.prepare(`SELECT ${columns} FROM orders WHERE id=?`).bind(id)
      : serial ? env.DB.prepare(`SELECT ${columns} FROM orders WHERE gift_serial=?`).bind(serial)
      : env.DB.prepare(
          `SELECT ${columns} FROM orders ORDER BY created_at DESC, id DESC LIMIT 25 OFFSET ?`,
        ).bind(page * 25);
    return json((await query.all()).results);
  }
  const route = url.pathname.match(/^\/api\/admin\/orders\/([^/]+)\/(confirm|cancel|refund|resend|revoke)$/);
  if (request.method !== 'POST' || !route || !uuid.test(route[1]))
    throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const [, id, action] = route;
  const input = await body(request);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first<Order>();
  if (!order) throw new HttpError(404, 'Pedido não encontrado.');
  if (['confirm', 'cancel', 'refund'].includes(action) && order.method !== 'pix')
    throw new HttpError(409, 'Atualize pagamentos de cartão pelo Asaas.');
  let statement: D1PreparedStatement;
  const now = epoch();
  if (action === 'confirm') {
    if (
      input.verified !== true ||
      typeof input.reference !== 'string' ||
      !/^[A-Z0-9-]{8,40}$/i.test(input.reference.trim())
    ) {
      throw new HttpError(400, 'Confira o crédito e informe a referência exclusiva do banco.');
    }
    if (order.payment_status !== 'pending')
      throw new HttpError(409, 'Somente Pix pendentes podem ser confirmados.');
    statement = env.DB.prepare(
      `UPDATE OR IGNORE orders SET payment_status='paid', delivery_status='queued', confirmed_at=?,
      bank_reference=?,revision=revision+1 WHERE id=? AND revision=?`,
    ).bind(now, input.reference.trim().toUpperCase(), id, order.revision);
  } else if (action === 'resend') {
    if (order.payment_status !== 'paid' || !['sent', 'failed', 'revoked'].includes(order.delivery_status)) {
      throw new HttpError(409, 'Reenvio permitido para pedidos pagos com envio já processado.');
    }
    statement = env.DB.prepare(
      "UPDATE orders SET delivery_status='queued',revision=revision+1 WHERE id=? AND revision=?",
    ).bind(id, order.revision);
  } else if (action === 'revoke') {
    if (input.verified !== true || order.payment_status !== 'paid' ||
      !['queued', 'sent', 'failed'].includes(order.delivery_status))
      throw new HttpError(409, 'Confirme a revogação do acesso para um pedido pago.');
    statement = env.DB.prepare(
      "UPDATE orders SET delivery_status='revoked',revision=revision+1 WHERE id=? AND revision=?",
    ).bind(id, order.revision);
  } else {
    const next = action === 'cancel' ? 'canceled' : 'refunded';
    if (
      input.verified !== true ||
      (action === 'cancel' ? order.payment_status !== 'pending' : order.payment_status !== 'paid')
    ) {
      throw new HttpError(409, 'Confira o extrato e o estado do pedido antes de alterar.');
    }
    statement = env.DB.prepare(
      "UPDATE orders SET payment_status=?,delivery_status='revoked',revision=revision+1 WHERE id=? AND revision=?",
    ).bind(next, id, order.revision);
  }
  // The first statement controls subsequent audit and revocation through SQLite changes().
  const result = await env.DB.batch([
    statement,
    env.DB.prepare(
      'INSERT INTO admin_audit (order_id,actor,action,created_at) SELECT ?,?,?,? WHERE changes()=1',
    ).bind(id, actor, action, now),
    env.DB.prepare(
      "UPDATE deliveries SET state='revoked' WHERE changes()=1 AND order_id=? AND ?!='confirm' AND state!='revoked'",
    ).bind(id, action),
  ]);
  if (!result[0].meta.changes)
    throw new HttpError(409, 'Pedido alterado ou referência bancária já utilizada.');
  return json({ ok: true });
}
