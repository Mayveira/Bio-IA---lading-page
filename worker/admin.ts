import { admin, body, epoch, HttpError, json, sameOrigin, uuid } from './core';
import { discoverMetrics } from './discover';
import { readiness } from './readiness';
import type { Env, Order } from './core';

export async function adminRoute(request: Request, env: Env, url: URL) {
  const actor = await admin(request, env);
  if (request.method === 'GET' && url.pathname === '/api/admin/discover/metrics') return discoverMetrics(env);
  if (request.method === 'GET' && url.pathname === '/api/admin/readiness')
    return json(await readiness(request, env));
  if (request.method === 'GET' && url.pathname === '/api/admin/orders') {
    const page = Number(url.searchParams.get('page') ?? '0');
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new HttpError(400, 'Página inválida.');
    const id = url.searchParams.get('id');
    if (id && !uuid.test(id)) throw new HttpError(400, 'Código do pedido inválido.');
    const columns =
      'id,name,email,product,amount,method,checkout_id,payment_status,delivery_status,created_at,confirmed_at';
    const query = id
      ? env.DB.prepare(`SELECT ${columns} FROM orders WHERE id=?`).bind(id)
      : env.DB.prepare(
          `SELECT ${columns} FROM orders ORDER BY created_at DESC, id DESC LIMIT 25 OFFSET ?`,
        ).bind(page * 25);
    return json((await query.all()).results);
  }
  const route = url.pathname.match(/^\/api\/admin\/orders\/([^/]+)\/(confirm|cancel|refund|resend)$/);
  if (request.method !== 'POST' || !route || !uuid.test(route[1]))
    throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const [, id, action] = route;
  const input = await body(request);
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first<Order>();
  if (!order) throw new HttpError(404, 'Pedido não encontrado.');
  if (action !== 'resend' && order.method !== 'pix')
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
    if (order.payment_status !== 'paid' || !['sent', 'failed'].includes(order.delivery_status)) {
      throw new HttpError(409, 'Reenvio permitido para pedidos pagos com envio já processado.');
    }
    statement = env.DB.prepare(
      "UPDATE orders SET delivery_status='queued',revision=revision+1 WHERE id=? AND revision=?",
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
