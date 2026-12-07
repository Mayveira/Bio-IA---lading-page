import { adminRoute } from './admin';
import { body, epoch, HttpError, json, rateLimit, sameOrigin, settings, validEmail } from './core';
import type { Env } from './core';
import { dispatchDelivery, download } from './delivery';
import { createOrder, orderStatus, webhook } from './orders';
import { publishedPolicies, purchasableOffer } from './readiness';
import { discoverEvent, discoverReport, reportSettings } from './discover';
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
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/admin/')) return await adminRoute(request, env, url);
      if (request.method === 'GET') {
        if (url.pathname === '/api/discover/report-settings') return reportSettings(request, env);
        if (url.pathname === '/api/offer') {
          const offer = await purchasableOffer(request, env);
          return json({
            ...offer,
            displayPrice: offer.amount
              ? new Intl.NumberFormat('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                }).format(offer.amount / 100)
              : null,
          });
        }
        if (url.pathname.startsWith('/api/download/'))
          return await download(env, url.pathname.split('/').at(-1) ?? '');
      }
      if (request.method === 'POST') {
        if (url.pathname === '/api/webhooks/asaas') return await webhook(request, env);
        sameOrigin(request, env);
        if (url.pathname === '/api/discover/events') return await discoverEvent(request, env);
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
    ]);
    await dispatchDelivery(env);
  },
} satisfies ExportedHandler<Env>;
