import { isBeneficiary } from '../src/book-launch';
import { isProduct } from '../src/commerce-catalog';
import {
  body,
  epoch,
  equalSecret,
  HttpError,
  json,
  money,
  PRODUCT,
  rateLimit,
  uuid,
  validEmail,
} from './core';
import type { Env, Order } from './core';
import { purchasableOffer } from './readiness';
import { pixDetails } from './pix';
import { asaas, checkout } from './providers';
import type { Payment } from './providers';

export async function createOrder(request: Request, env: Env) {
  const input = await body(request);
  const { id: submittedId, method, name, email } = input;
  const product = input.product ?? PRODUCT;
  if (
    !isProduct(product) ||
    typeof submittedId !== 'string' ||
    !uuid.test(submittedId) ||
    (method !== 'pix' && method !== 'card') ||
    typeof name !== 'string' ||
    name.trim().length < 2 ||
    name.trim().length > 120 ||
    /[\x00-\x1f\x7f]/.test(name) ||
    !validEmail(email) ||
    input.terms !== true
  )
    throw new HttpError(400, 'Confira os dados e aceite as condições.');
  const beneficiary = input.beneficiary ?? null;
  if (beneficiary !== null && (product !== PRODUCT || !isBeneficiary(beneficiary))) {
    throw new HttpError(400, 'Selecione uma instituição válida.');
  }
  let gift: { recipient: string; email: string; message: string } | null = null;
  if (input.gift !== undefined) {
    if (product !== PRODUCT || env.GIFT_SALES_ENABLED !== 'true') throw new HttpError(409, 'Presente indisponível para esta oferta.');
    if (!input.gift || typeof input.gift !== 'object' || Array.isArray(input.gift)) {
      throw new HttpError(400, 'Confira os dados de quem vai receber.');
    }
    const raw = input.gift as Record<string, unknown>;
    const recipient = typeof raw.recipient === 'string' ? raw.recipient.trim() : '';
    const giftEmail = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
    const message = typeof raw.message === 'string' ? raw.message.trim().replace(/\r\n?/g, '\n') : '';
    if (!recipient || recipient.length > 100 || /[\u0000-\u001f\u007f]/.test(recipient) ||
        !validEmail(giftEmail) || message.length > 600 || message.split('\n').length > 15 ||
        /[\u0000-\u0009\u000b-\u001f\u007f]/.test(message)) {
      throw new HttpError(400, 'Confira o nome, o e-mail e a dedicatória de quem vai receber.');
    }
    gift = { recipient, email: giftEmail, message };
  }
  await rateLimit(request, env, 'order', 8);
  const offer = await purchasableOffer(request, env, product);
  const id = submittedId.toLowerCase();
  if (!offer.amount || !offer[method])
    throw new HttpError(503, 'As vendas ainda não estão disponíveis nesta modalidade.');
  if (
    input.termsVersion !== offer.termsVersion ||
    input.privacyVersion !== offer.privacyVersion ||
    input.amount !== offer.amount
  ) {
    throw new HttpError(409, 'A oferta mudou. Atualize a página antes de continuar.');
  }
  const inserted = await env.DB.prepare(
    `INSERT OR IGNORE INTO orders
    (id,name,email,product,amount,method,terms_version,privacy_version,created_at,source,gift_recipient,gift_email,gift_message,beneficiary) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  )
    .bind(
      id,
      name.trim(),
      email.trim().toLowerCase(),
      product,
      offer.amount,
      method,
      offer.termsVersion,
      offer.privacyVersion,
      epoch(),
      input.source === 'discover' ? 'discover' : null,
      gift?.recipient ?? null,
      gift?.email ?? null,
      gift?.message ?? null,
      beneficiary,
    )
    .run();
  const order = await env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(id).first<Order>();
  if (
    !order ||
    order.method !== method ||
    order.product !== product ||
    order.beneficiary !== beneficiary ||
    order.gift_recipient !== (gift?.recipient ?? null) ||
    order.gift_email !== (gift?.email ?? null) ||
    order.gift_message !== (gift?.message ?? null) ||
    order.amount !== offer.amount ||
    order.email !== email.trim().toLowerCase() ||
    order.name !== name.trim() ||
    order.payment_status !== 'pending'
  ) {
    throw new HttpError(409, 'Não foi possível retomar este pedido.');
  }
  if (method === 'pix') {
    return json(
      {
        id,
        status: order.payment_status,
        value: money(order.amount),
        ...(await pixDetails(id, order.amount, env)),
        sandbox: offer.sandbox,
      },
      inserted.meta.changes ? 201 : 200,
    );
  }

  let redirect = order.checkout_url;
  if (inserted.meta.changes) {
    const session = await checkout(env, order);
    await env.DB.prepare('UPDATE orders SET checkout_id=?,checkout_url=? WHERE id=?')
      .bind(session.id, session.url, id)
      .run();
    redirect = session.url;
  }
  if (!redirect)
    throw new HttpError(
      409,
      'Checkout indisponível. Se a falha persistir, atualize a página para iniciar outro pedido.',
    );
  if (order.created_at + 1800 <= epoch())
    throw new HttpError(409, 'Checkout expirado. Atualize a página para iniciar outro pedido.');
  return json({ id, status: 'pending', redirect }, inserted.meta.changes ? 201 : 200);
}

export async function orderStatus(request: Request, env: Env) {
  await rateLimit(request, env, 'order-status', 12);
  const { id, email } = await body(request);
  if (typeof id !== 'string' || !uuid.test(id) || !validEmail(email)) {
    throw new HttpError(400, 'Confira o código do pedido e o e-mail informado na compra.');
  }
  const status = await env.DB.prepare(
    'SELECT method, payment_status, delivery_status FROM orders WHERE id IN (?, ?) AND email=?',
  )
    .bind(id, id.toLowerCase(), email.toLowerCase())
    .first<Pick<Order, 'method' | 'payment_status' | 'delivery_status'>>();
  if (!status) throw new HttpError(404, 'Nenhum pedido encontrado com esses dados.');
  return json(status);
}

const paymentEvents = new Set([
  'PAYMENT_CONFIRMED',
  'PAYMENT_RECEIVED',
  'PAYMENT_DELETED',
  'PAYMENT_RESTORED',
  'PAYMENT_REFUNDED',
  'PAYMENT_PARTIALLY_REFUNDED',
  'PAYMENT_REFUND_IN_PROGRESS',
  'PAYMENT_REFUND_DENIED',
  'PAYMENT_CHARGEBACK_REQUESTED',
  'PAYMENT_CHARGEBACK_DISPUTE',
  'PAYMENT_AWAITING_CHARGEBACK_REVERSAL',
]);
const checkoutEvents = new Set(['CHECKOUT_PAID', 'CHECKOUT_CANCELED', 'CHECKOUT_EXPIRED']);
const disputed = new Set([
  'CHARGEBACK_REQUESTED',
  'CHARGEBACK_DISPUTE',
  'AWAITING_CHARGEBACK_REVERSAL',
  'REFUND_REQUESTED',
  'REFUND_IN_PROGRESS',
]);

function paymentStatus(
  payments: Payment[],
  order: Order,
  checkoutCanceled: boolean,
): Order['payment_status'] {
  if (payments.some((payment) => payment.status === 'REFUNDED' || payment.refunds?.length)) return 'refunded';
  if (payments.some((payment) => disputed.has(payment.status))) return 'disputed';
  const confirmedValue = payments
    .filter((payment) => !payment.deleted && ['CONFIRMED', 'RECEIVED'].includes(payment.status))
    .reduce((total, payment) => total + Math.round(payment.value * 100), 0);
  if (confirmedValue === order.amount) return 'paid';
  if (payments.some((payment) => payment.deleted) || (checkoutCanceled && order.payment_status === 'pending'))
    return 'canceled';
  if (checkoutCanceled && !payments.length) return order.payment_status;
  if (order.payment_status === 'paid') return 'disputed';
  return order.payment_status;
}

interface ProviderPayment extends Payment {
  checkoutSession?: string;
  externalReference?: string;
}

export async function webhook(request: Request, env: Env) {
  if (
    !env.ASAAS_KEY ||
    !(await equalSecret(env.ASAAS_WEBHOOK_TOKEN, request.headers.get('asaas-access-token')))
  ) {
    throw new HttpError(401, 'Notificação não autenticada.');
  }
  const event = await body(request);
  if (
    typeof event.id !== 'string' ||
    !/^[-_\w&.:]{1,200}$/.test(event.id) ||
    typeof event.event !== 'string'
  ) {
    throw new HttpError(400, 'Evento inválido.');
  }
  if (!paymentEvents.has(event.event) && !checkoutEvents.has(event.event)) return json({ ok: true });
  if (await env.DB.prepare('SELECT 1 FROM events WHERE id=?').bind(event.id).first())
    return json({ ok: true });
  const checkoutEvent = checkoutEvents.has(event.event);
  const payload = (checkoutEvent ? event.checkout : event.payment) as
    { id?: unknown; checkoutSession?: unknown; externalReference?: unknown } | undefined;
  if (typeof payload?.id !== 'string' || !/^[\w-]{1,100}$/.test(payload.id))
    throw new HttpError(400, 'Identificador inválido.');
  // Use only the IDs from the payload to locate candidates. Financial fields come from the API.
  let external =
    typeof payload.externalReference === 'string' && uuid.test(payload.externalReference)
      ? payload.externalReference
      : null;
  let checkoutId = checkoutEvent
    ? payload.id
    : typeof payload.checkoutSession === 'string'
      ? payload.checkoutSession
      : null;
  const findOrder = () =>
    env.DB.prepare(
      `SELECT * FROM orders WHERE method='card' AND
    (checkout_id=? OR payment_id=? OR id=?)`,
    )
      .bind(checkoutId, checkoutEvent ? null : payload.id, external)
      .first<Order>();
  let order = await findOrder();
  let retrieved: ProviderPayment | undefined;
  if (!order && !checkoutEvent) {
    retrieved = await asaas<ProviderPayment>(env, 'payments/' + payload.id);
    checkoutId = retrieved.checkoutSession ?? null;
    external =
      typeof retrieved.externalReference === 'string' && uuid.test(retrieved.externalReference)
        ? retrieved.externalReference
        : null;
    order = await findOrder();
  }
  if (!order) return json({ ok: true });
  if (checkoutEvent && checkoutId !== order.checkout_id) return json({ ok: true });
  if (!order.checkout_id) throw new HttpError(503, 'Vínculo do pedido em processamento.');
  const query = new URLSearchParams({ checkoutSession: order.checkout_id, limit: '100' });
  const list = await asaas<{ data: ProviderPayment[]; hasMore: boolean }>(env, 'payments?' + query);
  if (!Array.isArray(list.data) || list.hasMore) throw new HttpError(503, 'Conciliação precisa de revisão.');
  const payments = list.data.filter(
    (payment) =>
      payment.billingType === 'CREDIT_CARD' &&
      (!payment.checkoutSession || payment.checkoutSession === order.checkout_id),
  );
  if (!checkoutEvent && !payments.some((payment) => payment.id === payload.id)) {
    const payment = retrieved ?? (await asaas<ProviderPayment>(env, 'payments/' + payload.id));
    if (
      payment.id === payload.id &&
      payment.billingType === 'CREDIT_CARD' &&
      (payment.checkoutSession === order.checkout_id || payment.externalReference === order.id)
    )
      payments.push(payment);
    else return json({ ok: true });
  }
  const canceled = event.event === 'CHECKOUT_CANCELED' || event.event === 'CHECKOUT_EXPIRED';
  if (event.event === 'CHECKOUT_PAID' && !payments.length)
    throw new HttpError(503, 'Cobrança ainda indisponível para conciliação.');
  const status = paymentStatus(payments, order, canceled);
  if (event.event === 'CHECKOUT_PAID' && status === 'pending')
    throw new HttpError(503, 'Pagamento ainda em conciliação.');
  const update = await env.DB.batch([
    env.DB.prepare(
      `UPDATE orders SET payment_status=?, payment_id=COALESCE(payment_id,?),
      confirmed_at=CASE WHEN ?='paid' THEN COALESCE(confirmed_at,?) ELSE confirmed_at END,
      delivery_status=CASE WHEN ?=payment_status THEN delivery_status WHEN ?='paid' THEN 'queued'
        WHEN ? IN ('refunded','disputed','canceled') THEN 'revoked' ELSE delivery_status END,
      revision=revision+1 WHERE id=? AND revision=?`,
    ).bind(
      status,
      payments[0]?.id ?? null,
      status,
      epoch(),
      status,
      status,
      status,
      order.id,
      order.revision,
    ),
    env.DB.prepare('INSERT OR IGNORE INTO events SELECT ?,? WHERE changes()=1').bind(event.id, epoch()),
    env.DB.prepare(
      `UPDATE deliveries SET state='revoked' WHERE order_id=? AND state!='revoked'
      AND EXISTS (SELECT 1 FROM orders WHERE id=? AND payment_status IN ('refunded','disputed','canceled'))`,
    ).bind(order.id, order.id),
  ]);
  if (
    !update[0].meta.changes &&
    !(await env.DB.prepare('SELECT 1 FROM events WHERE id=?').bind(event.id).first())
  )
    throw new HttpError(503, 'Conciliação concorrente. Tente novamente.');
  return json({ ok: true });
}
