import { accountRoute, recordSiteUsage } from './accounts';
import { bookProduct, isProduct } from '../src/commerce-catalog';
import { christmasRedeem, courtesyDownload } from './courtesy';
import { toolkitDownload, toolkitSession } from './toolkit-download';
import { adminRoute } from './admin';
import { body, epoch, HttpError, json, rateLimit, readBody, sameOrigin, settings, validEmail } from './core';
import type { Env } from './core';
import { dispatchDelivery, download } from './delivery';
import { createOrder, orderStatus, webhook } from './orders';
import { publishedPolicies, purchasableOffer } from './readiness';
import { completeDiscover, downloadDiscovery, verifyDiscoverPhone, discoverEvent, discoverLead, discoverReport, reportSettings } from './discover';
import { discoveryDeliveryEvent, dispatchDiscovery } from './discover-delivery';
import { brevo } from './providers';

async function captureInterest(request: Request, env: Env) {
  const input = await body(request);
  if (!validEmail(input.email) || input.consent !== true)
    throw new HttpError(400, 'Informe um e-mail válido e confirme o consentimento.');
  if (
    !settings(env).interest ||
    input.privacyVersion !== env.PRIVACY_VERSION ||
    (env.MODE === 'producao' && !publishedPolicies(request, env).privacy)
  )
    throw new HttpError(503, 'Cadastro indisponível no momento.');
  await rateLimit(request, env, 'interest', 5);
  const email = input.email.toLowerCase();
  await env.DB.prepare(
    `INSERT INTO interests VALUES (?,?,?)
    ON CONFLICT(email) DO UPDATE SET consent_version=excluded.consent_version,consent_at=excluded.consent_at`,
  )
    .bind(email, env.PRIVACY_VERSION, epoch())
    .run();
  const result = await brevo(env, 'contacts', {
    email,
    listIds: [Number(env.BREVO_LIST)],
    updateEnabled: true,
  });
  if (!result.ok) throw new HttpError(502, 'Não foi possível concluir o cadastro. Tente novamente.');
  return json({ ok: true });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/account/')) return await accountRoute(request, env, url);
      if (url.pathname === '/api/site-usage' && request.method === 'POST') return await recordSiteUsage(request, env);
      if (url.pathname.startsWith('/api/admin/')) return await adminRoute(request, env, url);
      if (request.method === 'GET') {
        if (url.pathname === '/' && env.MODE === 'homologacao') {
          const [database, pdf] = await Promise.allSettled([
            env.DB.prepare(`SELECT
                (SELECT COUNT(*) FROM sqlite_schema WHERE type='table' AND name IN
                  ('orders','deliveries','events','admin_audit','interests','rate_limits','discover_metrics',
                   'discover_marketing_consents','courtesy_copies','discover_leads')) AS total,
                EXISTS(SELECT 1 FROM pragma_table_info('orders') WHERE name='gift_email') AS gifts,
                EXISTS(SELECT 1 FROM pragma_table_info('discover_leads') WHERE name='contact_allowed') AS registration`)
              .first<{ total: number; gifts: number; registration: number }>(),
            env.BOOK_KEY ? env.BOOKS.head(env.BOOK_KEY) : Promise.resolve(null),
          ]);
          return json({
            ambiente: 'homologacao',
            banco: database.status === 'fulfilled',
            tabelas: database.status === 'fulfilled' && database.value?.total === 10 &&
              database.value.gifts === 1 && database.value.registration === 1,
            pdf: pdf.status === 'fulfilled' && (pdf.value?.size ?? 0) > 0,
            pedidosHabilitados: env.SALES_ENABLED === 'true',
          });
        }
        if (url.pathname === '/api/toolkit/session') return await toolkitSession(request, env);
        if (url.pathname === '/api/discover/report-settings') return reportSettings(request, env);
        if (url.pathname === '/api/offer') {
          const product = url.searchParams.get('produto') ?? bookProduct;
          if (!isProduct(product)) throw new HttpError(404, 'Produto não encontrado.');
          const offer = await purchasableOffer(request, env, product);
          return json({
            ...offer,
            gift: product === bookProduct && env.GIFT_SALES_ENABLED === 'true' && (offer.pix || offer.card),
            displayPrice: offer.amount
              ? new Intl.NumberFormat('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                }).format(offer.amount / 100)
              : null,
          });
        }
        const legacy = url.pathname.match(/^\/api\/(cortesia\/)?download\/([a-f0-9]{64})$/);
        if (legacy) return new Response(null, { status: 303, headers: {
          Location: (legacy[1] ? '/presente/#' : '/exemplar/#') + legacy[2],
          'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
        } });
      }
      if (request.method === 'POST') {
        if (url.pathname === '/api/webhooks/asaas') return await webhook(request, env);
        if (url.pathname === '/api/webhooks/brevo-discovery') return await discoveryDeliveryEvent(request, env);
        sameOrigin(request, env);
        if (url.pathname === '/api/cortesia/natal') return await christmasRedeem(request, env);
        if (url.pathname === '/api/exemplar' || url.pathname === '/api/cortesia/exemplar') {
          await rateLimit(request, env, 'book-download', 30);
          if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded')
            throw new HttpError(415, 'Formato de dados inválido.');
          const form = new URLSearchParams(await readBody(request, 2048));
          const token = form.get('token') ?? '';
          const email = form.get('email')?.trim().toLowerCase();
          if (form.get('license') !== 'personal-v1' || !validEmail(email))
            throw new HttpError(400, 'Informe seu e-mail e aceite a licença de uso pessoal.');
          return await (url.pathname === '/api/exemplar' ? download : courtesyDownload)(env, token, email);
        }
        if (url.pathname === '/api/toolkit/session') return await toolkitSession(request, env);
        if (url.pathname === '/api/toolkit/logout') return await toolkitSession(request, env, true);
        if (url.pathname === '/api/toolkit/download') return await toolkitDownload(request, env);
        if (url.pathname === '/api/discover/events') return await discoverEvent(request, env);
        if (url.pathname === '/api/discover/phone/verify') return await verifyDiscoverPhone(request, env);
        if (url.pathname === '/api/discover/complete') return await completeDiscover(request, env, ctx);
        if (url.pathname === '/api/discover/download') return await downloadDiscovery(request, env);
        if (url.pathname === '/api/discover/lead') return await discoverLead(request, env);
        if (url.pathname === '/api/discover/report') return await discoverReport(request, env);
        if (url.pathname === '/api/orders') return await createOrder(request, env);
        if (url.pathname === '/api/orders/status') return await orderStatus(request, env);
        if (url.pathname === '/api/interest') return await captureInterest(request, env);
      }
      throw new HttpError(404, 'Recurso não encontrado.');
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      console.error('request_failed');
      return json({ error: 'Serviço temporariamente indisponível.' }, 503);
    }
  },
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM rate_limits WHERE expires_at<=?').bind(epoch()),
      env.DB.prepare('DELETE FROM events WHERE created_at<?').bind(epoch() - 90 * 86400),
      ...(env.DISCOVER_PHONE_REQUIRED === 'true' ? [env.DB.prepare('DELETE FROM discover_phone_challenges WHERE expires_at<=?').bind(epoch())] : []),
      ...(env.CHRISTMAS_BOOK_KEY ? [env.DB.prepare('DELETE FROM christmas_invites WHERE expires_at<=? AND lease_until<=?').bind(epoch(), epoch())] : []),
    ]);
    await Promise.all([dispatchDelivery(env), dispatchDiscovery(env)]);
  },
} satisfies ExportedHandler<Env>;
