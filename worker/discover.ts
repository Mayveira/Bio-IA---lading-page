import { approvedQuestionnaire, tracks, validBank } from '../src/discover/content';
import { browserEvents } from '../src/discover/events';
import { evaluate, validateAnswers } from '../src/discover/scoring';
import { body, epoch, HttpError, json, rateLimit, uuid, validEmail } from './core';
import type { Env } from './core';
import { discoverPdf } from './discover-pdf';
import { brevo } from './providers';
import { publishedPolicies } from './readiness';

const bank = approvedQuestionnaire;
const versionReady = () => !!bank && validBank(bank.items);

async function increment(env: Env, event: string, track: string, step: number) {
  if (env.DISCOVER_METRICS_ENABLED !== 'true') return;
  await env.DB.prepare(
    `INSERT INTO discover_metrics (day,event,track,step,total) VALUES (?,?,?,?,1)
    ON CONFLICT(day,event,track,step) DO UPDATE SET total=total+1`,
  )
    .bind(new Date().toISOString().slice(0, 10), event, track, step)
    .run();
}

function canSend(request: Request, env: Env) {
  return (
    versionReady() &&
    !!env.TURNSTILE_SECRET &&
    !!env.BREVO_KEY &&
    validEmail(env.BREVO_SENDER) &&
    !!env.PRIVACY_VERSION &&
    (env.RATE_SECRET?.length ?? 0) >= 32 &&
    (env.MODE !== 'producao' || publishedPolicies(request, env).privacy)
  );
}

export function reportSettings(request: Request, env: Env) {
  const available = canSend(request, env);
  return json({
    available,
    marketing: available && Number.isSafeInteger(Number(env.BREVO_DISCOVER_LIST)) && Number(env.BREVO_DISCOVER_LIST) > 0,
    privacyVersion: available ? env.PRIVACY_VERSION : undefined,
  });
}

export async function discoverEvent(request: Request, env: Env) {
  if (!versionReady() || env.DISCOVER_METRICS_ENABLED !== 'true') return json({ ok: true });
  await rateLimit(request, env, 'discover-event', 60);
  const { event, track, step } = await body(request);
  if (
    !browserEvents.some((allowed) => allowed === event) ||
    !tracks.some(({ id }) => id === track) ||
    (step !== 1 && step !== 2 && step !== 3)
  )
    throw new HttpError(400, 'Evento inválido.');
  await increment(env, String(event), String(track), step);
  return json({ ok: true });
}

async function ensureHuman(token: string, request: Request, env: Env) {
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    signal: AbortSignal.timeout(6000),
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET!, response: token }),
  });
  if (!result.ok) throw new HttpError(503, 'Verificação indisponível. Tente novamente.');
  const evidence = await result.json<{ success?: boolean; action?: string; hostname?: string }>();
  if (
    !evidence.success ||
    evidence.action !== 'discover_report' ||
    evidence.hostname !== new URL(request.url).hostname
  ) {
    throw new HttpError(400, 'Não foi possível verificar a solicitação. Refaça a verificação.');
  }
}

export async function discoverReport(request: Request, env: Env) {
  if (!bank || !canSend(request, env)) throw new HttpError(503, 'Envio de relatórios indisponível.');
  await rateLimit(request, env, 'discover-report', 5);
  const input = await body(request);
  const track = tracks.find(({ id }) => id === input.track);
  if (!track || input.version !== bank.version || input.privacyVersion !== env.PRIVACY_VERSION)
    throw new HttpError(409, 'Atualize a página antes de solicitar o relatório.');
  if (
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 100 ||
    /[\x00-\x1f\x7f]/.test(input.name) ||
    !validEmail(input.email) ||
    typeof input.token !== 'string' ||
    !input.token ||
    input.token.length > 2048 ||
    typeof input.requestId !== 'string' ||
    !uuid.test(input.requestId) ||
    !validateAnswers(input.answers, bank.items, track.id) ||
    typeof input.marketing !== 'boolean'
  )
    throw new HttpError(400, 'Confira os dados informados.');
  const list = Number(env.BREVO_DISCOVER_LIST);
  if (input.marketing && (!Number.isSafeInteger(list) || list < 1)) {
    throw new HttpError(409, 'O cadastro de novidades está indisponível. Atualize a página.');
  }
  await ensureHuman(input.token, request, env);
  const email = input.email.toLowerCase();
  const outcome = evaluate(bank.items, track.id, input.answers);
  const bytes = await discoverPdf(input.name.trim(), track.title, bank.version, outcome);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  await increment(env, 'report_request', track.id, 0).catch(() => {});
  const report = await brevo(env, 'smtp/email', {
    sender: { name: 'BIO-IA™', email: env.BREVO_SENDER },
    to: [{ email }],
    subject: 'Seu relatório BIO-IA™ Discover',
    textContent: 'Seu relatório de autoavaliação BIO-IA™ Discover está em anexo.',
    attachment: [{ content: btoa(binary), name: 'BIO-IA-Discover.pdf' }],
    headers: { idempotencyKey: input.requestId },
  });
  if (!report.ok) throw new HttpError(502, 'O relatório não pôde ser enviado. Tente novamente.');
  if (!input.marketing) return json({ ok: true, marketing: false });

  // Keep report delivery independent from the separate newsletter integration.
  try {
    await env.DB.prepare(
      `INSERT INTO discover_marketing_consents (email,consent_version,consent_at)
      VALUES (?,?,?) ON CONFLICT(email) DO UPDATE SET consent_version=excluded.consent_version, consent_at=excluded.consent_at`,
    )
      .bind(email, env.PRIVACY_VERSION, epoch())
      .run();
    const subscribed = await brevo(env, 'contacts', { email, listIds: [list], updateEnabled: true });
    if (!subscribed.ok) return json({ ok: true, marketing: false });
    await increment(env, 'lead_registered', track.id, 0).catch(() => {});
    return json({ ok: true, marketing: true });
  } catch {
    return json({ ok: true, marketing: false });
  }
}

export async function discoverMetrics(env: Env) {
  const [metrics, conversions] = await env.DB.batch([
    env.DB.prepare(`SELECT day,event,track,step,total FROM discover_metrics
      WHERE day>=date('now','-29 days') ORDER BY day DESC,event,track,step`),
    env.DB.prepare(`SELECT date(confirmed_at,'unixepoch') AS day, COUNT(*) AS total,
      COUNT(CASE WHEN source='discover' THEN 1 END) AS from_discover FROM orders
      WHERE confirmed_at>=unixepoch(date('now','-29 days')) GROUP BY day ORDER BY day DESC`),
  ]);
  return json({ events: metrics.results, confirmedStoreOrders: conversions.results });
}
