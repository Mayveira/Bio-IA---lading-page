import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { after, before, test } from 'node:test';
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
let failure = false;
let mf, db, bundleDir, jwtKey;

const bindings = {
  MODE: 'local',
  SALES_ENABLED: 'true',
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
        if (url.host === 'api.brevo.com' && url.pathname === '/v3/smtp/email') {
          assert.equal(request.headers.get('api-key'), bindings.BREVO_KEY);
          if (failure) return Response.json({ code: 'temporary' }, { status: 503 });
          emails.push(await request.json());
          return Response.json({ messageIds: ['mail-' + emails.length] });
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
      ['0001_initial.sql', '0002_discover.sql'].map((file) => readFile('worker/migrations/' + file, 'utf8')),
    )
  ).join('\n');
  await db.batch(
    migration
      .split(';')
      .map((text) => text.trim())
      .filter(Boolean)
      .map((sql) => db.prepare(sql)),
  );
  const bucket = await mf.getR2Bucket('BOOKS');
  await bucket.put('fixture.pdf', '%PDF-fixture');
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
const mailLink = (index) => emails[index].textContent.match(/https:\/\/[^\s]+/)[0].replace(origin, '');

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
  const data = order('pix');
  assert.equal((await call('/api/orders', data, { origin: 'https://outro.example' })).status, 403);
  assert.equal((await call('/api/orders', { ...data, amount: 1 })).status, 409);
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
  assert.equal((await call(mailLink(0))).status, 200);
  await db.prepare('UPDATE deliveries SET expires_at=1 WHERE order_id=?').bind(data.id).run();
  assert.equal((await call(mailLink(0))).status, 404);
  assert.equal((await write(data.id, 'resend')).status, 200);
  await tick();
  assert.equal(emails.length, 2);
  assert.equal(await (await call(mailLink(1))).text(), '%PDF-fixture');
  assert.equal((await write(data.id, 'refund', { verified: true })).status, 200);
  assert.equal((await call(mailLink(1))).status, 404);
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
  assert.equal((await call(mailLink(2))).status, 200);
  second.status = 'REFUNDED';
  const refund = { id: 'evt-refunded&01', event: 'PAYMENT_REFUNDED', payment: { id: second.id } };
  assert.equal((await notify(refund)).status, 200);
  assert.equal((await status(data.id)).payment_status, 'refunded');
  assert.equal((await call(mailLink(2))).status, 404);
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
  await bucket.put('fixture.pdf', '%PDF-fixture');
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

test('Discover valida faixa, fronteiras, empate e respostas não aplicáveis', async () => {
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

test('Discover valida Turnstile, recupera falhas, entrega PDF e separa marketing e métricas', async () => {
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
  assert.equal(pdf.getTitle(), 'BIO-IA Discover');
  assert.ok(pdf.getPageCount() >= 1);
  assert.equal(attachment.name, 'BIO-IA-Discover.pdf');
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
