import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { after, before, beforeEach, test } from 'node:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { Miniflare, convertV4MiniflareOptions, Response } from 'miniflare';

const origin = 'https://homologacao.example.test';
const adminToken = 'admin-test-secret-unsafe-in-prod-1234';
const issuer = 'https://bio-test.cloudflareaccess.com';
const audience = 'test-audience';
const webhookToken = 'webhook-test-secret-unsafe-in-prod-1234';
const availablePayments = new Map();
const checkoutRequests = [];
const emails = [];
const contacts = [];
const smsMessages = [];
let failure = false;
let mf, db, bundleDir, jwtKey, bookFixture;

const bindings = {
  MODE: 'local',
  SALES_ENABLED: 'true',
  TOOLKIT_SALES_ENABLED: 'true',
  GIFT_SALES_ENABLED: 'true',
  PIX_ENABLED: 'true',
  CARD_ENABLED: 'true',
  SITE_ORIGIN: origin,
  PRICE_CENTS: '12345',
  TERMS_VERSION: 'teste-1',
  PRIVACY_VERSION: 'teste-1',
  MAX_INSTALLMENTS: '6',
  BOOK_KEY: 'fixture.pdf',
  LOCAL_ADMIN_TOKEN: adminToken,
  DOWNLOAD_SECRET: 'download-test-unsafe-in-prod-123456789',
  RATE_SECRET: 'rate-test-unsafe-in-prod-123456789012',
  ACCESS_TEAM: new URL(issuer).host,
  ACCESS_AUD: audience,
  ADMIN_EMAILS: 'admin@example.test',
  DISCOVER_OWNER_EMAIL: 'admin@example.test',
  COURTESY_OWNER_EMAIL: 'admin@example.test',
  CHRISTMAS_BOOK_KEY: 'fixture.pdf',
  ASAAS_KEY: 'sandbox-mock',
  ASAAS_WEBHOOK_TOKEN: webhookToken,
  BREVO_KEY: 'brevo-mock',
  BREVO_SENDER: 'test@example.test',
  BREVO_LIST: '12',
  BREVO_DISCOVER_LIST: '15',
  TURNSTILE_SECRET: 'turnstile-mock',
  DISCOVER_METRICS_ENABLED: 'true',
};

before(async () => {
  bundleDir = await mkdtemp(join(tmpdir(), 'bio-test-'));
  execFileSync(
    './node_modules/.bin/wrangler',
    [
      'deploy',
      'tests/worker-entry.ts',
      '--config',
      'worker/wrangler.toml',
      '--dry-run',
      '--outdir',
      bundleDir,
    ],
    { env: { ...process.env, WRANGLER_SEND_METRICS: 'false', XDG_CONFIG_HOME: bundleDir }, stdio: 'pipe' },
  );
  const keys = await generateKeyPair('RS256');
  jwtKey = keys.privateKey;
  const jwk = { ...(await exportJWK(keys.publicKey)), kid: 'bio-test-signer', alg: 'RS256' };
  mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: [
        {
          type: 'ESModule',
          path: 'worker-entry.js',
          contents: (await readFile(join(bundleDir, 'worker-entry.js'), 'utf8')).split(
            '//# sourceMappingURL=',
          )[0],
        },
      ],
      compatibilityDate: '2026-11-20',
      compatibilityFlags: ['nodejs_compat'],
      bindings,
      d1Databases: ['DB'],
      r2Buckets: ['BOOKS'],
      outboundService: async (request) => {
        const url = new URL(request.url);
        if (url.origin === issuer && url.pathname === '/cdn-cgi/access/certs') {
          return Response.json({ keys: [jwk] });
        }
        if (url.host === 'api-sandbox.asaas.com' && url.pathname === '/v3/checkouts') {
          assert.equal(request.headers.get('access_token'), bindings.ASAAS_KEY);
          checkoutRequests.push(await request.json());
          return Response.json({ id: 'checkout-' + checkoutRequests.length });
        }
        if (url.host === 'api-sandbox.asaas.com' && url.pathname === '/v3/payments') {
          return Response.json({
            data: availablePayments.get(url.searchParams.get('checkoutSession')) ?? [],
            hasMore: false,
          });
        }
        if (url.host === 'api-sandbox.asaas.com' && url.pathname.startsWith('/v3/payments/')) {
          const id = url.pathname.split('/').at(-1);
          const payment = [...availablePayments.values()].flat().find((candidate) => candidate.id === id);
          return payment ? Response.json(payment) : new Response(null, { status: 404 });
        }
        if (url.host === 'challenges.cloudflare.com' && url.pathname === '/turnstile/v0/siteverify') {
          const fields = new URLSearchParams(await request.text());
          assert.equal(fields.get('secret'), bindings.TURNSTILE_SECRET);
          return Response.json({
            success: fields.get('response') === 'valid-test',
            hostname: new URL(origin).hostname,
            action: 'discover_report',
          });
        }
        if (url.host === 'api.brevo.com' && url.pathname === '/v3/transactionalSMS/sms') {
          smsMessages.push(await request.json());
          return Response.json({ messageId: 123 });
        }
        if (url.host === 'api.brevo.com' && url.pathname === '/v3/smtp/statistics/events') {
          assert.equal(request.headers.get('api-key'), bindings.BREVO_KEY);
          assert.equal(request.method, 'GET');
          const messageId = url.searchParams.get('messageId');
          const email = url.searchParams.get('email');
          return Response.json({ events: [
            { messageId: 'other', email, event: 'delivered' },
            { messageId, email, event: messageId === 'poll-delivered' ? 'delivered' : 'deferred' },
          ] });
        }
        if (url.host === 'api.brevo.com' && url.pathname === '/v3/smtp/email') {
          assert.equal(request.headers.get('api-key'), bindings.BREVO_KEY);
          if (failure) return Response.json({ code: 'temporary' }, { status: 503 });
          emails.push(await request.json());
          return Response.json({ messageId: 'mail-' + emails.length, messageIds: ['mail-' + emails.length] });
        }
        if (url.host === 'api.brevo.com' && url.pathname === '/v3/contacts') {
          contacts.push(await request.json());
          return new Response(null, { status: 204 });
        }
        return new Response(null, { status: 502 });
      },
    }),
  );
  // Legacy option adapter keeps the test harness configuration compact.
  db = await mf.getD1Database('DB');
  const migration = (
    await Promise.all(
      ['0001_initial.sql', '0002_discover.sql', '0003_courtesy.sql', '0004_gift_orders.sql', '0005_discover_leads.sql', '0006_discover_registration.sql', '0007_order_beneficiary.sql', '0008_christmas_invites.sql', '0009_personal_copies.sql', '0010_discover_phone.sql', '0011_discover_reports.sql'].map((file) => readFile('worker/migrations/' + file, 'utf8')),
    )
  ).join('\n');
  await db.batch(
    migration
      .split(';')
      .map((text) => text.trim())
      .filter(Boolean)
      .map((sql) => db.prepare(sql)),
  );
  const book = await PDFDocument.create();
  book.setTitle('Biologia da IA · exemplar fictício de homologação');
  book.addPage().drawText('Arquivo de teste. Sem conteúdo comercial.');
  bookFixture = await book.save();
  const bucket = await mf.getR2Bucket('BOOKS');
  await bucket.put('fixture.pdf', bookFixture);
});

beforeEach(async () => {
  await db.prepare('DELETE FROM rate_limits').run();
});

after(async () => {
  await mf?.dispose();
  if (bundleDir) await rm(bundleDir, { recursive: true, force: true });
});

function call(path, data, extra = {}) {
  const headers = { origin, ...extra };
  return mf.dispatchFetch(
    origin + path,
    data === undefined
      ? { headers }
      : {
          method: 'POST',
          headers: { ...headers, 'content-type': 'application/json' },
          body: JSON.stringify(data),
        },
  );
}
const admin = { authorization: 'Bearer ' + adminToken };
const notify = (data, token = webhookToken) =>
  call('/api/webhooks/asaas', data, { 'asaas-access-token': token });
function order(method, options = {}) {
  return {
    id: crypto.randomUUID(),
    name: 'Cliente Teste',
    email: 'buyer@example.test',
    amount: 12345,
    method,
    terms: true,
    privacyVersion: 'teste-1',
    termsVersion: 'teste-1',
    ...options,
  };
}
const write = (id, action, data = {}) => call(`/api/admin/orders/${id}/${action}`, data, admin);
const status = (id) =>
  db.prepare('SELECT payment_status,delivery_status FROM orders WHERE id=?').bind(id).first();
const tick = () => call('/__test_tick');
const mailLink = (index) => new URL(emails[index].textContent.match(/https:\/\/[^\s]+/)[0]);
function redeem(link, email, license = 'personal-v1', requestOrigin = origin) {
  const route = link.pathname === '/presente/' ? '/api/cortesia/exemplar' : '/api/exemplar';
  return mf.dispatchFetch(origin + route, {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: link.hash.slice(1), email, license }).toString(),
  });
}
const redeemMail = (index, email = emails[index].messageVersions[0].to[0].email) =>
  redeem(mailLink(index), email);


test('Access verifica assinatura, destino, expiração e administradora autorizada', async () => {
  const signed = (email, aud, exp = '5m') =>
    new SignJWT({ email })
      .setProtectedHeader({ alg: 'RS256', kid: 'bio-test-signer' })
      .setIssuer(issuer)
      .setAudience(aud)
      .setSubject('admin-test-id')
      .setIssuedAt()
      .setExpirationTime(exp)
      .sign(jwtKey);
  const check = async (token) =>
    (
      await call('/api/admin/orders', undefined, {
        'cf-access-jwt-assertion': await token,
      })
    ).status;
  assert.equal(await check(signed('admin@example.test', audience)), 200);
  assert.equal(await check(signed('visitante@example.test', audience)), 403);
  assert.equal(await check(signed('admin@example.test', 'wrong-audience')), 401);
  assert.equal(await check(signed('admin@example.test', audience, 1)), 401);
});

test('Pix pendente exige privilégio, conciliação e referência bancária única', async () => {
  const data = { ...order('pix'), beneficiary: 'abrace' };
  assert.equal((await call('/api/orders', data, { origin: 'https://outro.example' })).status, 403);
  assert.equal((await call('/api/orders', { ...data, amount: 1 })).status, 409);
  assert.equal((await call('/api/orders', { ...data, beneficiary: 'outra' })).status, 400);
  const created = await call('/api/orders', data);
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), {
    id: data.id,
    status: 'pending',
    value: 'R$\u00a0123,45',
    key: null,
    code: null,
    qr: null,
    sandbox: true,
  });
  assert.equal((await call('/api/orders', data)).status, 200);
  assert.equal((await call('/api/orders', { ...data, beneficiary: 'casa-de-ismael' })).status, 409);
  await tick();
  assert.equal(emails.length, 0);
  assert.equal((await call('/api/admin/orders')).status, 401);
  assert.equal(
    (await call('/api/admin/orders', undefined, { ...admin, authorization: 'Bearer forged' })).status,
    401,
  );
  assert.equal((await call('/api/admin/orders', undefined, admin)).status, 200);
  const lookupData = { id: data.id, email: data.email.toUpperCase() };
  const lookup = () => call('/api/orders/status', lookupData);
  const pending = await lookup();
  assert.equal(pending.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await pending.json(), {
    method: 'pix',
    payment_status: 'pending',
    delivery_status: 'waiting',
  });
  const mismatch = await call('/api/orders/status', { id: data.id, email: 'other@example.test' });
  const missing = await call('/api/orders/status', { id: crypto.randomUUID(), email: data.email });
  assert.equal(mismatch.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(await mismatch.json(), await missing.json());
  assert.equal(
    (await call('/api/orders/status', lookupData, { origin: 'https://outro.example' })).status,
    403,
  );
  assert.equal((await write(data.id, 'confirm', { reference: 'E123456789', verified: false })).status, 400);
  assert.equal((await write(data.id, 'confirm', { reference: 'E123456789', verified: true })).status, 200);
  const other = order('pix');
  assert.equal((await call('/api/orders', other)).status, 201);
  assert.equal((await write(other.id, 'confirm', { reference: 'E123456789', verified: true })).status, 409);
  assert.equal((await write(other.id, 'cancel', { verified: true })).status, 200);
  await tick();
  await tick();
  assert.equal(emails.length, 1);
  const issued = await db.prepare('SELECT expires_at FROM deliveries WHERE order_id=?').bind(data.id).first();
  assert.ok(Math.abs(issued.expires_at - Math.floor(Date.now() / 1000) - 7 * 86400) < 10);
  assert.equal((await redeemMail(0, 'wrong@example.test')).status, 404);
  assert.equal((await redeemMail(0)).status, 200);
  await db.prepare('UPDATE deliveries SET expires_at=1 WHERE order_id=?').bind(data.id).run();
  assert.equal((await redeemMail(0)).status, 404);
  assert.equal((await write(data.id, 'resend')).status, 200);
  await tick();
  assert.equal(emails.length, 2);
  const delivery = await redeemMail(1);
  assert.equal(delivery.headers.get('Content-Type'), 'application/pdf');
  assert.equal(delivery.headers.get('Cache-Control'), 'private, no-store');
  const received = await PDFDocument.load(await delivery.arrayBuffer());
  assert.match(received.getTitle(), /^Biologia da IA · BIO-V/);
  assert.equal(received.getPageCount(), 1);
  assert.equal((await write(data.id, 'refund', { verified: true })).status, 200);
  assert.equal((await redeemMail(1)).status, 404);
  assert.equal((await status(data.id)).payment_status, 'refunded');
  assert.deepEqual(await (await lookup()).json(), {
    method: 'pix',
    payment_status: 'refunded',
    delivery_status: 'revoked',
  });

  const audits = await db
    .prepare('SELECT action FROM admin_audit WHERE order_id=? ORDER BY id')
    .bind(data.id)
    .all();
  assert.deepEqual(
    audits.results.map((row) => row.action),
    ['confirm', 'resend', 'refund'],
  );
});

test('Asaas simulado confirma parcelas pelo valor consultado e revoga ao estornar', async () => {
  const data = order('card', { source: 'discover' });
  const created = await call('/api/orders', data);
  assert.equal(created.status, 201);
  assert.equal(
    (await created.json()).redirect,
    'https://sandbox.asaas.com/checkoutSession/show?id=checkout-1',
  );
  assert.equal((await call('/api/orders', data)).status, 200);
  assert.equal(checkoutRequests.length, 1);
  assert.equal(checkoutRequests[0].externalReference, data.id);
  assert.deepEqual(checkoutRequests[0].chargeTypes, ['DETACHED', 'INSTALLMENT']);
  assert.equal(checkoutRequests[0].installment.maxInstallmentCount, 6);
  const event = { id: 'evt-paid&01', event: 'CHECKOUT_PAID', checkout: { id: 'checkout-1' } };
  assert.equal((await notify(event, 'forged')).status, 401);
  assert.equal((await notify(event)).status, 503);
  const first = {
    id: 'pay-one',
    billingType: 'CREDIT_CARD',
    status: 'CONFIRMED',
    value: 61.72,
    checkoutSession: 'checkout-1',
  };
  const second = { ...first, id: 'pay-two', value: 61.73, status: 'PENDING' };
  availablePayments.set('checkout-1', [first, second]);
  assert.equal((await notify(event)).status, 503);
  assert.equal((await status(data.id)).payment_status, 'pending');
  second.status = 'CONFIRMED';
  const duplicate = await Promise.all([notify(event), notify(event)]);
  assert.deepEqual(
    duplicate.map((response) => response.status),
    [200, 200],
  );
  await tick();
  await tick();
  assert.equal(emails.length, 3);
  const delivery = await redeemMail(2);
  assert.equal(delivery.status, 200);
  assert.equal((await PDFDocument.load(await delivery.arrayBuffer())).getPageCount(), 1);
  const copies = await db.prepare('SELECT DISTINCT gift_serial FROM orders WHERE copy_issued_at IS NOT NULL').all();
  assert.equal(copies.results.length, 2);
  second.status = 'REFUNDED';
  const refund = { id: 'evt-refunded&01', event: 'PAYMENT_REFUNDED', payment: { id: second.id } };
  assert.equal((await notify(refund)).status, 200);
  assert.equal((await status(data.id)).payment_status, 'refunded');
  assert.equal((await redeemMail(2)).status, 404);
  assert.equal((await notify(event)).status, 200);
  assert.equal((await status(data.id)).payment_status, 'refunded');
});

test('Checkout expirado, consentimento de marketing e QR condicionado ao beneficiário', async () => {
  const data = order('card');
  assert.equal((await call('/api/orders', data)).status, 201);
  assert.equal(
    (await notify({ id: 'evt-expired', event: 'CHECKOUT_EXPIRED', checkout: { id: 'checkout-2' } })).status,
    200,
  );
  assert.equal((await status(data.id)).payment_status, 'canceled');
  assert.equal(
    (await call('/api/interest', { email: 'interesse@example.test', consent: false })).status,
    400,
  );
  const interest = { email: 'interesse@example.test', consent: true, privacyVersion: 'teste-1' };
  assert.equal((await call('/api/interest', interest)).status, 200);
  assert.deepEqual(contacts, [{ email: interest.email, listIds: [12], updateEnabled: true }]);
  const response = await call('/__test_pix');
  assert.equal(response.status, 200, response.ok ? '' : await response.text());
  const pix = await response.json();
  assert.equal(pix.withoutBeneficiary, null);
  assert.match(pix.code, /^00020126.*br\.gov\.bcb\.pix.*5406123\.45.*6304[0-9A-F]{4}$/);
  assert.match(pix.qr, /^data:image\/png;base64,/);
});

test('Falha transacional permanece recuperável com a mesma entrega', async () => {
  const data = order('pix');
  assert.equal((await call('/api/orders', data)).status, 201);
  assert.equal((await write(data.id, 'confirm', { reference: 'E876543210', verified: true })).status, 200);
  failure = true;
  await tick();
  assert.equal((await status(data.id)).delivery_status, 'queued');
  const delivery = await db
    .prepare('SELECT id,attempts FROM deliveries WHERE order_id=?')
    .bind(data.id)
    .first();
  assert.equal(delivery.attempts, 1);
  await db.prepare('UPDATE deliveries SET available_at=0 WHERE id=?').bind(delivery.id).run();
  failure = false;
  await tick();
  assert.equal((await status(data.id)).delivery_status, 'sent');
  assert.equal(emails.at(-1).headers.idempotencyKey, delivery.id);
});

test('diagnóstico exige autenticação e oferta bloqueia compra sem arquivo privado', async () => {
  await db.prepare('DELETE FROM rate_limits').run();
  const bucket = await mf.getR2Bucket('BOOKS');
  const readinessPath = '/api/admin/readiness';
  assert.equal((await call(readinessPath)).status, 401);
  const report = await (await call(readinessPath, undefined, admin)).json();
  assert.deepEqual(report, {
    sandbox: true,
    salesEnabled: true,
    database: true,
    book: true,
    overdueDeliveries: 0,
    policies: { terms: false, privacy: false },
    pixEnabled: true,
    cardEnabled: true,
    pixConfigured: true,
    cardConfigured: true,
    interestConfigured: true,
  });

  await bucket.delete('fixture.pdf');
  const unavailable = await (await call('/api/offer')).json();
  assert.equal(unavailable.pix, false);
  assert.equal(unavailable.card, false);
  assert.equal(unavailable.displayPrice, null);
  assert.equal(unavailable.interest, true);
  const data = order('card');
  const before = checkoutRequests.length;
  assert.equal((await call('/api/orders', data)).status, 503);
  assert.equal(checkoutRequests.length, before);
  assert.equal(await status(data.id), null);
  assert.equal((await (await call(readinessPath, undefined, admin)).json()).book, false);
  await bucket.put('fixture.pdf', '');
  assert.equal((await (await call('/api/offer')).json()).card, false);
  await bucket.put('fixture.pdf', bookFixture);
  assert.equal((await (await call('/api/offer')).json()).card, true);
});

test('produção ignora cabeçalhos do cliente e exige políticas do build antes da oferta', async () => {
  const terms = 'a'.repeat(64);
  const privacy = 'b'.repeat(64);
  const headers = { 'X-Bio-Policy-Terms': terms, 'X-Bio-Policy-Privacy': privacy };
  const closed = await (await call('/__test_launch/api/offer', undefined, headers)).json();
  assert.equal(closed.card, false);
  assert.equal(closed.interest, false);
  const oldPolicy = await (await call('/__test_launch/api/offer?build=old')).json();
  assert.equal(oldPolicy.card, false);
  const launch = await (await call('/__test_launch/api/offer?build=approved')).json();
  assert.equal(launch.card, true);
  assert.equal(launch.pix, false);
  assert.equal(launch.interest, true);
  const data = order('pix', { termsVersion: terms, privacyVersion: privacy });
  const denied = await call('/__test_launch/api/orders?build=approved', data);
  assert.equal(denied.status, 503);
  assert.equal(await status(data.id), null);
  const card = order('card', { termsVersion: terms, privacyVersion: privacy });
  const notPublished = await call('/__test_launch/api/orders', card, headers);
  assert.equal(notPublished.status, 503);
  assert.equal(await status(card.id), null);
});

const discoverAnswers = (value) =>
  Object.fromEntries(
    ['base', 'intelligence', 'organization'].flatMap((dimension) =>
      [0, 1, 2, 3, 4].map((index) => [dimension + '-' + index, value]),
    ),
  );

test('Discovery valida faixa, fronteiras, empate e respostas não aplicáveis', async () => {
  const score = async (answers) => (await call('/__test_discover_scores', { answers })).json();
  const low = await score(discoverAnswers('0'));
  assert.equal(low.assessment.total, 0);
  assert.equal(low.assessment.profile, 'Explorador');
  assert.deepEqual(low.assessment.priorities, ['base', 'intelligence', 'organization']);
  assert.deepEqual(low.boundaries, [
    'Explorador',
    'Explorador',
    'Aprendiz',
    'Aprendiz',
    'Conector',
    'Conector',
    'Integrador',
    'Integrador',
    'Estrategista',
    'Estrategista',
  ]);
  assert.equal((await score(discoverAnswers('4'))).assessment.total, 100);
  assert.equal(
    (await score({ ...discoverAnswers('4'), 'base-0': 'na', 'base-1': 'na' })).assessment.total,
    100,
  );
  const partial = await score({ ...discoverAnswers('4'), 'base-0': 'na', 'base-1': 'na', 'base-2': 'na' });
  assert.equal(partial.assessment.results[0].score, null);
  assert.equal(partial.assessment.total, null);
  assert.deepEqual(partial.assessment.priorities, ['base']);
  assert.equal(
    (await call('/__test_discover_scores', { answers: { ...discoverAnswers('4'), 'base-0': '5' } })).status,
    400,
  );
});

test('Discovery valida Turnstile, recupera falhas, entrega PDF e separa marketing e métricas', async () => {
  const settings = await (await call('/api/discover/report-settings')).json();
  assert.equal(settings.available, true);
  const request = {
    requestId: crypto.randomUUID(),
    name: 'João da Silva',
    email: 'discover@example.test',
    track: 'individual',
    token: 'valid-test',
    version: 'bio-ia-1',
    privacyVersion: 'teste-1',
    answers: discoverAnswers('3'),
    marketing: false,
  };
  const beforeEmails = emails.length;
  const beforeContacts = contacts.length;
  assert.equal((await call('/api/discover/report', { ...request, token: 'bad' })).status, 400);
  assert.equal(emails.length, beforeEmails);
  failure = true;
  assert.equal((await call('/api/discover/report', request)).status, 502);
  failure = false;
  assert.deepEqual(await (await call('/api/discover/report', request)).json(), {
    ok: true,
    marketing: false,
  });
  assert.equal(contacts.length, beforeContacts);
  const attachment = emails.at(-1).attachment[0];
  const pdf = await PDFDocument.load(Buffer.from(attachment.content, 'base64'));
  assert.equal(pdf.getTitle(), 'BIO-IA Discovery');
  assert.ok(pdf.getPageCount() >= 1);
  assert.equal(attachment.name, 'BIO-IA-Discovery.pdf');
  assert.deepEqual(
    await (
      await call('/api/discover/report', { ...request, requestId: crypto.randomUUID(), marketing: true })
    ).json(),
    { ok: true, marketing: true },
  );
  assert.equal(contacts.length, beforeContacts + 1);
  assert.deepEqual(contacts.at(-1).listIds, [15]);
  assert.equal(
    (
      await db
        .prepare('SELECT consent_version FROM discover_marketing_consents WHERE email=?')
        .bind(request.email)
        .first()
    ).consent_version,
    'teste-1',
  );
  assert.equal(
    (await call('/api/discover/events', { event: 'start', track: 'individual', step: 1 })).status,
    200,
  );
  assert.equal(
    (await call('/api/discover/events', { event: 'purchase', track: 'individual', step: 1 })).status,
    400,
  );
  assert.equal((await call('/api/admin/discover/metrics')).status, 401);
  const metrics = await (await call('/api/admin/discover/metrics', undefined, admin)).json();
  assert.ok(metrics.events.some((row) => row.event === 'lead_registered'));
  assert.ok(
    metrics.confirmedStoreOrders.some((row) => row.from_discover === 1 && row.total >= row.from_discover),
  );
  assert.equal(JSON.stringify(metrics).includes(request.email), false);
});

test('Discovery registra contato consentido separado do relatório e exige autenticação para a consulta', async () => {
  const input = {
    name: 'Contato Fictício', email: 'lead@example.test', whatsapp: '(11) 91234-5678',
    track: 'individual', privacyVersion: 'teste-1', contactConsent: true, token: 'valid-test',
  };
  const beforeEmails = emails.length;
  assert.equal((await call('/api/discover/lead', { ...input, contactConsent: false })).status, 400);
  assert.equal((await call('/api/discover/lead', { ...input, token: 'bad' })).status, 400);
  assert.equal((await call('/api/discover/lead', { ...input, whatsapp: '+55' })).status, 400);
  assert.equal((await call('/api/discover/lead', input)).status, 200);
  assert.equal((await call('/api/discover/lead', { ...input, name: 'Outro nome' })).status, 200);
  assert.equal(emails.length, beforeEmails);
  assert.equal((await call('/api/admin/discover/leads')).status, 401);
  assert.equal((await call('/api/admin/discover/leads', undefined, admin)).status, 403);
  const { leads } = await (await call('/api/admin/discover/leads', undefined, await discoveryOwner())).json();
  assert.equal(leads.length, 1);
  assert.equal(leads[0].name, input.name);
  assert.equal(leads[0].whatsapp, '+5511912345678');
  assert.equal(leads[0].consent_version, input.privacyVersion);
});

test('cadastro antes do diagnóstico funciona sem autorizar novidades', async () => {
  const email = 'cadastro-ficticio@example.test';
  const beforeEmails = emails.length;
  const beforeContacts = contacts.length;
  const response = await call('/api/discover/lead', {
    name: 'Pessoa fictícia', email, whatsapp: '', track: 'organization',
    privacyVersion: 'teste-1', contactConsent: false, registration: true, token: 'valid-test',
  }, { 'cf-connecting-ip': '192.0.2.76' });
  assert.equal(response.status, 200);
  const { reportPass } = await response.json();
  assert.ok(reportPass);
  const lead = await db.prepare('SELECT whatsapp,contact_allowed FROM discover_leads WHERE email=?').bind(email).first();
  assert.deepEqual(lead, { whatsapp: null, contact_allowed: 0 });
  assert.equal(emails.length, beforeEmails);
  assert.equal(contacts.length, beforeContacts);
  const path = '/api/discover/report';
  const report = { reportPass, track: 'organization', version: 'bio-ia-1', privacyVersion: 'teste-1',
    marketing: false, answers: discoverAnswers('3'), requestId: crypto.randomUUID() };
  const tampered = reportPass.slice(0, -1) + (reportPass.endsWith('a') ? 'b' : 'a');
  assert.equal((await call(path, { ...report, reportPass: tampered })).status, 400);
  assert.equal((await call(path, { ...report, track: 'individual' })).status, 409);
  assert.equal((await call(path, { ...report, email: 'outro@example.test' })).status, 200);
  assert.deepEqual(emails.at(-1).to, [{ email }]);
  assert.match(emails.at(-1).htmlContent, /Seu relatório está pronto/);
  assert.ok(emails.at(-1).attachment[0].content);
  assert.equal(contacts.length, beforeContacts);
});

test('biblioteca Word exige pedido Toolkit pago, link enviado e modelo permitido', async () => {
  const bucket = await mf.getR2Bucket('BOOKS');
  await bucket.put('toolkit/word/v1/e01.docx', 'fixture-word');
  const id = crypto.randomUUID();
  const token = 'b'.repeat(64);
  const tokenHash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))).toString('hex');
  const now = Math.floor(Date.now() / 1000);
  await db.prepare(`INSERT INTO orders (id,name,email,product,amount,method,payment_status,terms_version,privacy_version,created_at)
    VALUES (?,?,?, ?,100,'pix','paid','teste-1','teste-1',?)`)
    .bind(id, 'Comprador fictício', 'word@example.test', 'biologia-da-ia-digital', now).run();
  await db.prepare(`INSERT INTO deliveries (id,order_id,token_hash,expires_at,state,available_at)
    VALUES (?,?,?,?,'sent',?)`).bind(crypto.randomUUID(), id, tokenHash, now + 3600, now).run();
  const download = (model = 'e01') => call('/api/toolkit/download', { token, model });
  assert.equal((await download()).status, 404);
  assert.equal((await call('/api/toolkit/session', { token })).status, 404);
  assert.equal((await call('/api/toolkit/session')).status, 404);
  await db.prepare("UPDATE orders SET product='bio-ia-toolkit' WHERE id=?").bind(id).run();
  assert.equal((await download('../fixture.pdf')).status, 404);
  const file = await download();
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('Cache-Control'), 'private, no-store');
  assert.match(file.headers.get('Content-Disposition'), /bio-ia-e01\.docx/);
  assert.equal(await file.text(), 'fixture-word');
  const login = await call('/api/toolkit/session', { token });
  assert.equal(login.status, 200);
  const session = login.headers.get('Set-Cookie');
  assert.match(session, /; Path=\/; Secure; HttpOnly; SameSite=Lax;/);
  const cookie = session.split(';')[0];
  assert.deepEqual(await (await call('/api/toolkit/session', undefined, { cookie })).json(), { workspace: id });
  assert.equal((await call('/api/toolkit/download', { model: 'e01' }, { cookie })).status, 200);
  assert.match((await call('/api/toolkit/logout', {}, { cookie })).headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await redeem(new URL('/exemplar/#' + token, origin), 'buyer@example.test')).status, 404);
  await db.prepare("UPDATE orders SET payment_status='refunded' WHERE id=?").bind(id).run();
  assert.equal((await download()).status, 404);
  assert.equal((await call('/api/toolkit/session', undefined, { cookie })).status, 404);
});

test('área de cortesia recusa acesso anônimo e exige identidade exclusiva da autora', async () => {
  const response = await call('/api/admin/cortesia/');
  assert.equal(response.status, 401);
  assert.equal((await call('/api/admin/cortesia/dedicatoria.jpg')).status, 401);
  assert.equal((await call('/api/admin/cortesia/', undefined, admin)).status, 404);
});


test('cortesia emite PDF, consulta série, renova e revoga o link sem enviar e-mail', async () => {
  const token = await new SignJWT({ email: 'admin@example.test' })
    .setProtectedHeader({ alg: 'RS256', kid: 'bio-test-signer' }).setIssuer(issuer)
    .setAudience(audience).setSubject('admin-test-id').setIssuedAt().setExpirationTime('5m').sign(jwtKey);
  const access = { 'cf-access-jwt-assertion': token };
  const path = '/api/admin/cortesia/exemplares';
  const payload = { id: crypto.randomUUID(), name: 'Ana Fictícia', email: 'ana@example.test', message: 'Boas leituras!' };
  assert.equal((await call(path, payload)).status, 401);
  assert.equal((await call(path, payload, admin)).status, 404);
  assert.equal((await call(path, payload, { ...access, origin: 'https://outra.example' })).status, 403);
  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.addPage();
  const bucket = await mf.getR2Bucket('BOOKS');
  await bucket.put('fixture.pdf', await pdf.save());
  const emailCount = emails.length;
  const issue = await call(path, payload, access);
  assert.equal(issue.status, 201);
  const copy = await issue.json();
  assert.match(copy.serial, /^BIO-\d{2}(?:-[A-F0-9]{4}){3}$/);
  assert.deepEqual(await (await call(path, payload, access)).json(), copy);
  assert.equal((await call(path, { ...payload, name: 'Outra pessoa' }, access)).status, 409);
  const lookup = await (await call(path + '?serie=' + copy.serial, undefined, access)).json();
  assert.equal(lookup.email, payload.email);
  assert.equal(lookup.url, undefined);
  assert.equal((await call(path, undefined, admin)).status, 404);
  const list = await (await call(path, undefined, access)).json();
  assert.equal(list.copies[0].serial, copy.serial);
  assert.equal(list.copies[0].url, undefined);
  const giftUrl = new URL(copy.url);
  assert.equal(giftUrl.pathname, '/presente/');
  assert.equal((await redeem(giftUrl, 'wrong@example.test')).status, 404);
  assert.equal((await redeem(giftUrl, payload.email, '')).status, 400);
  assert.equal((await redeem(giftUrl, payload.email, 'personal-v1', 'https://outra.example')).status, 403);
  const download = await redeem(giftUrl, payload.email);
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('Cache-Control'), 'private, no-store');
  const personalized = await PDFDocument.load(await download.arrayBuffer());
  assert.equal(personalized.getPageCount(), 3);
  assert.ok(personalized.getTitle().endsWith(copy.serial));
  await db.prepare('UPDATE courtesy_copies SET expires_at=1 WHERE serial=?').bind(copy.serial).run();
  assert.equal((await redeem(giftUrl, payload.email)).status, 404);
  const renewed = await (await call(path + '/' + copy.serial + '/renovar', {}, access)).json();
  assert.equal(renewed.serial, copy.serial);
  assert.notEqual(renewed.url, copy.url);
  assert.equal((await redeem(new URL(renewed.url), payload.email)).status, 200);
  assert.equal((await redeem(giftUrl, payload.email)).status, 404);
  assert.equal((await call(path + '/' + copy.serial + '/revogar', {}, access)).status, 200);
  assert.equal((await redeem(new URL(renewed.url), payload.email)).status, 404);
  assert.equal(emails.length, emailCount);
});


test('catálogo protege preços, ativos e vínculo dos pedidos de Toolkit e conjunto', async () => {
  const toolkit = 'bio-ia-toolkit';
  const bundle = 'biologia-da-ia-com-toolkit';
  assert.equal((await call('/api/offer?produto=produto-inexistente')).status, 404);
  const offer = product => call('/api/offer?produto=' + product).then(r => r.json());
  assert.equal((await offer(toolkit)).card, false);
  assert.equal((await offer(bundle)).amount, null);
  const bucket = await mf.getR2Bucket('BOOKS');
  const names = [...Array.from({ length: 11 }, (_, i) => 'e' + String(i + 1).padStart(2, '0')),
    'prontuario-executivo', 'prontuario-aprofundado', 'maturidade', 'roteiro'];
  for (const name of names) await bucket.put('toolkit/word/v1/' + name + '.docx', 'fixture-word');
  assert.equal((await offer(toolkit)).amount, 29700);
  assert.equal((await offer(bundle)).amount, 39700);

  const toolkitOrder = order('card', { product: toolkit, amount: 29700 });
  assert.equal((await call('/api/orders', { ...toolkitOrder, amount: 19000 })).status, 409);
  assert.equal((await call('/api/orders', toolkitOrder)).status, 201);
  assert.equal(checkoutRequests.at(-1).items[0].name, 'BIO-IA™ Toolkit');
  assert.equal(checkoutRequests.at(-1).items[0].value, 297);
  const bundleOrder = order('pix', { product: bundle, amount: 39700 });
  assert.equal((await call('/api/orders', bundleOrder)).status, 201);
  assert.equal((await db.prepare('SELECT product FROM orders WHERE id=?').bind(bundleOrder.id).first()).product, bundle);
  assert.equal((await call('/api/orders', { ...bundleOrder, product: toolkit, amount: 29700 })).status, 409);
  await bucket.delete('toolkit/word/v1/roteiro.docx');
  assert.equal((await offer(bundle)).pix, false);
  assert.equal((await offer(toolkit)).card, false);
});


test('presente pago é entregue ao destinatário com PDF individual e revogado após reembolso', async () => {
  const owner = 'remetente@example.test';
  const recipient = 'destinataria@example.test';
  const input = order('pix', { email: owner, gift: { recipient: 'Destinatária Fictícia', email: recipient, message: 'Boas leituras!' } });
  const headers = { 'cf-connecting-ip': '192.0.2.92' };
  assert.equal((await call('/api/orders', { ...input, gift: { ...input.gift, email: 'inválido' } }, headers)).status, 400);
  assert.equal((await call('/api/orders', input, headers)).status, 201);
  assert.equal((await call('/api/orders', { ...input, gift: { ...input.gift, recipient: 'Outro nome' } }, headers)).status, 409);
  const bucket = await mf.getR2Bucket('BOOKS');
  assert.equal(await bucket.head('gifts/' + input.id + '.pdf'), null);
  const start = emails.length;
  assert.equal((await write(input.id, 'confirm', { verified: true, reference: 'TESTEGIFT0001' })).status, 200);
  for (let attempt = 0; attempt < 8 && !emails.slice(start).some(mail => mail.messageVersions?.[0]?.to?.[0]?.email === recipient); attempt++) {
    await tick();
  }
  const index = emails.findIndex((mail, i) => i >= start && mail.messageVersions?.[0]?.to?.[0]?.email === recipient);
  assert.ok(index >= start);
  assert.match(emails[index].subject, /presente/);
  const path = mailLink(index);
  assert.equal((await redeem(path, owner)).status, 404);
  const download = await redeem(path, recipient);
  assert.equal(download.status, 200);
  const pdf = await PDFDocument.load(await download.arrayBuffer());
  const row = await db.prepare('SELECT gift_serial FROM orders WHERE id=?').bind(input.id).first();
  assert.match(row.gift_serial, /^BIO-V\d{2}(?:-[A-F0-9]{4}){3}$/);
  assert.ok(pdf.getTitle().endsWith(row.gift_serial));
  const found = await (await call('/api/admin/orders?serie=' + row.gift_serial, undefined, admin)).json();
  assert.equal(found[0].gift_email, recipient);
  assert.equal(pdf.getPageCount(), 3);
  assert.equal((await call('/api/orders/status', { id: input.id, email: recipient })).status, 404);
  assert.equal((await call('/api/orders/status', { id: input.id, email: owner })).status, 200);
  assert.equal((await write(input.id, 'revoke', { verified: true })).status, 200);
  assert.equal((await redeem(path, recipient)).status, 404);
  assert.equal((await status(input.id)).payment_status, 'paid');
  assert.equal((await write(input.id, 'refund', { verified: true })).status, 200);
});

test('convite de Natal vincula a cópia ao e-mail e evita duplicar o envio', async () => {
  const token = await new SignJWT({ email: 'admin@example.test' })
    .setProtectedHeader({ alg: 'RS256', kid: 'bio-test-signer' }).setIssuer(issuer)
    .setAudience(audience).setSubject('admin-test-id').setIssuedAt().setExpirationTime('5m').sign(jwtKey);
  const access = { 'cf-access-jwt-assertion': token };
  const adminPath = '/api/admin/cortesia/convites-natal';
  const email = 'presente-natal@example.test';
  assert.equal((await call(adminPath, { email })).status, 401);
  const issued = await call(adminPath, { email }, access);
  assert.equal(issued.status, 201);
  const invite = new URL((await issued.json()).url);
  assert.equal(invite.pathname, '/presente/natal/');
  const data = { token: invite.hash.slice(1), name: 'Pessoa Fictícia', cpf: '529.982.247-25',
    whatsapp: '61999990000', email, accepted: true };
  const path = '/api/cortesia/natal';
  const count = emails.length;
  assert.equal((await call(path, { ...data, email: 'outra@example.test' })).status, 404);
  assert.equal((await call(path, { ...data, cpf: '111.111.111-11' })).status, 400);
  assert.equal((await call(path, data)).status, 200);
  assert.equal((await call(path, data)).status, 200);
  assert.equal(emails.length, count + 1);
  const mail = emails.at(-1);
  assert.equal(mail.messageVersions[0].to[0].email, email);
  assert.match(mail.textContent, /a você e à sua família um Feliz Natal/);
  assert.ok(!mail.textContent.includes(data.cpf));
  const link = new URL(mail.textContent.match(/https?:\/\/[^\s]+/)[0]);
  const download = await redeem(link, email);
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('Cache-Control'), 'private, no-store');
  const pdf = await PDFDocument.load(await download.arrayBuffer());
  assert.match(pdf.getTitle(), /^Biologia da IA · BIO-/);
});

test('Discovery limita a duas conclusões por modalidade e celular verificado', async () => {
  const api = '/__test_phone/api/discover/';
  const email = 'celular-ficticio@example.test';
  const start = async track => {
    const response = await call(api + 'lead', { name: 'Pessoa fictícia', email,
      whatsapp: '(61) 99999-0000', track, privacyVersion: 'teste-1', contactConsent: false,
      registration: true, token: 'valid-test' });
    assert.equal(response.status, 200);
    const { challengeId, reportPass } = await response.json();
    assert.equal(reportPass, undefined);
    const sms = smsMessages.at(-1);
    assert.equal(sms.recipient, '+5561999990000');
    const code = sms.content.match(/\b\d{6}\b/)[0];
    const bad = code === '111111' ? '000000' : '111111';
    assert.equal((await call(api + 'phone/verify', { challengeId, code: bad })).status, 400);
    const verified = await call(api + 'phone/verify', { challengeId, code });
    assert.equal(verified.status, 200);
    assert.equal((await call(api + 'phone/verify', { challengeId, code })).status, 400);
    return (await verified.json()).reportPass;
  };
  const reportPass = await start('individual');
  const data = { track: 'individual', version: 'bio-ia-1', reportPass, answers: discoverAnswers('3'),
    requestId: crypto.randomUUID(), privacyVersion: 'teste-1', marketing: false };
  assert.equal((await call(api + 'report', data)).status, 403);
  assert.equal((await call(api + 'complete', data)).status, 200);
  assert.equal((await call(api + 'complete', data)).status, 200);
  assert.equal((await call(api + 'report', data)).status, 200);
  assert.equal((await call(api + 'complete', { ...data, requestId: crypto.randomUUID() })).status, 200);
  assert.equal((await call(api + 'complete', { ...data, requestId: crypto.randomUUID() })).status, 409);
  assert.equal((await call(api + 'complete', { ...data, track: 'organization', requestId: crypto.randomUUID() })).status, 409);
  const organization = { ...data, track: 'organization', reportPass: await start('organization'), requestId: crypto.randomUUID() };
  assert.equal((await call(api + 'complete', organization)).status, 200);
});

async function discoveryOwner() {
  const token = await new SignJWT({ email: 'admin@example.test' })
    .setProtectedHeader({ alg: 'RS256', kid: 'bio-test-signer' })
    .setIssuer(issuer).setAudience(audience).setSubject('admin-test-id')
    .setIssuedAt().setExpirationTime('5m').sign(jwtKey);
  return { 'cf-access-jwt-assertion': token };
}

test('Discovery persiste, protege o PDF, deduplica e confirma entrega só pelo webhook', async () => {
  const path = '/__test_delivery/api';
  const email = 'delivery@example.test';
  const registration = { name: '=Fictício', email, whatsapp: '', track: 'individual',
    privacyVersion: 'teste-1', registration: true, reportConsent: true, contactConsent: false, token: 'valid-test' };
  assert.equal((await call(path + '/discover/lead', { ...registration, reportConsent: false })).status, 400);
  assert.equal((await call(path + '/discover/lead', { ...registration, email: 'other@example.test' })).status, 403);
  const enroll = await call(path + '/discover/lead', registration);
  assert.equal(enroll.status, 200);
  const { reportPass } = await enroll.json();
  const input = { reportPass, track: 'individual', version: 'bio-ia-1', requestId: crypto.randomUUID(),
    answers: discoverAnswers('3') };
  const offset = emails.length;
  const complete = await call(path + '/discover/complete', input);
  assert.equal(complete.status, 200);
  const { score, scores, delivery } = await complete.json();
  assert.equal(score, 75);
  assert.deepEqual(scores.map(item => item.score), [75, 75, 75]);
  assert.equal(delivery, 'queued');
  assert.equal((await call(path + '/discover/complete', input)).status, 200);
  assert.equal((await call(path + '/discover/complete', { ...input, requestId: crypto.randomUUID() })).status, 409);
  assert.equal((await call(path + '/discover/download', { ...input, reportPass: 'other' })).status, 400);
  const file = await call(path + '/discover/download', input);
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  assert.ok((await PDFDocument.load(await file.arrayBuffer())).getPageCount() >= 3);
  const row = () => db.prepare('SELECT * FROM discover_reports WHERE id=?').bind(input.requestId).first();
  for (let i = 0; i < 30 && (await row()).status === 'sending'; i++)
    await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal((await row()).status, 'accepted');
  assert.equal(emails.length, offset + 1);
  assert.equal(emails[offset].to[0].email, email);
  assert.equal(Object.keys(JSON.parse((await row()).answers)).length, 15);
  const event = { event: 'delivered', email, 'message-id': (await row()).provider_id, tags: ['discovery-' + input.requestId] };
  assert.equal((await call(path + '/webhooks/brevo-discovery', event)).status, 403);
  await call(path + '/webhooks/brevo-discovery', event, { authorization: 'Bearer fixture-brevo-webhook-token-12345678' });
  assert.equal((await row()).status, 'delivered');
  const csv = '/api/admin/discover/reports.csv';
  assert.equal((await call(csv, undefined, admin)).status, 403);
  const exported = await call(csv, undefined, await discoveryOwner());
  assert.equal(exported.status, 200);
  assert.ok((await exported.text()).includes("'=Fictício"));

  const second = await (await call(path + '/discover/lead', registration)).json();
  const fallback = { ...input, reportPass: second.reportPass, requestId: crypto.randomUUID() };
  failure = true;
  try {
    assert.equal((await call(path + '/discover/complete', fallback)).status, 200);
    assert.equal((await call(path + '/discover/download', fallback)).status, 200);
    const state = () => db.prepare('SELECT status FROM discover_reports WHERE id=?').bind(fallback.requestId).first();
    for (let i = 0; i < 30 && (await state()).status !== 'uncertain'; i++)
      await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal((await state()).status, 'uncertain');
  } finally {
    failure = false;
  }
});

test('Discovery confirma entrega pela consulta autenticada ao Brevo sem webhook', async () => {
  for (const providerId of ['poll-delivered', 'poll-deferred']) {
    await db.prepare(`INSERT INTO discover_reports
      (id,grant_key,name,email,track,questionnaire_version,privacy_version,answers,scores,created_at,updated_at,status,provider_id)
      VALUES (?,?,?,?,?,?,?,?,?,unixepoch()-180,unixepoch()-180,'accepted',?)`)
      .bind(providerId, providerId, 'Fictício', 'poll@example.test', 'individual', 'bio-ia-1', 'teste-1', '{}', '{}', providerId).run();
  }
  assert.equal((await call('/__test_discovery_poll')).status, 204);
  const { results } = await db.prepare("SELECT id,status FROM discover_reports WHERE id LIKE 'poll-%' ORDER BY id").all();
  assert.deepEqual(results, [
    { id: 'poll-deferred', status: 'accepted' },
    { id: 'poll-delivered', status: 'delivered' },
  ]);
});
