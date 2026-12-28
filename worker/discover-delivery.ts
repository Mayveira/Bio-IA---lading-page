import { approvedQuestionnaire, dimensions, scale, tracks } from '../src/discover/content';
import { evaluate, itemKey, validateAnswers } from '../src/discover/scoring';
import { body, epoch, equalSecret, HttpError, json, uuid, validEmail } from './core';
import type { Env } from './core';
import { discoverPdf } from './discover-pdf';
import { brevo } from './providers';

type Report = {
  id: string; name: string; email: string; track: string; questionnaire_version: string;
  answers: string; status: string; attempts: number;
};

export async function reportPdf(report: Report) {
  const bank = approvedQuestionnaire;
  const track = tracks.find(({ id }) => id === report.track);
  const answers: unknown = JSON.parse(report.answers);
  if (!bank || bank.version !== report.questionnaire_version || !track ||
      !validateAnswers(answers, bank.items, track.id))
    throw new HttpError(409, 'Versão do relatório indisponível.');
  const responses = dimensions.map(({ id, title }) => ({
    title,
    items: bank.items[track.id][id].map(([question], index) => {
      const answer = scale.find(({ value }) => value === answers[itemKey(id, index)]);
      return { question, answer: answer?.label ?? '' };
    }),
  }));
  return discoverPdf(report.name, track.title, bank.version, evaluate(bank.items, track.id, answers), responses);
}

export async function sendDiscovery(env: Env, id: string) {
  if (env.DISCOVER_REPORTS_ENABLED !== 'true' || !env.BREVO_KEY ||
      !validEmail(env.BREVO_SENDER) ||
      (env.MODE === 'producao' && (env.BREVO_DISCOVER_WEBHOOK_SECRET?.length ?? 0) < 32)) return;
  const report = await env.DB.prepare(`UPDATE discover_reports SET status='sending', updated_at=?, attempts=attempts+1
    WHERE id=? AND status='queued' RETURNING *`).bind(epoch(), id).first<Report>();
  if (!report) return;
  let status = 'uncertain';
  let providerId: string | null = null;
  try {
    const bytes = await reportPdf(report);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const response = await brevo(env, 'smtp/email', {
      sender: { name: 'BIO-IA™', email: env.BREVO_SENDER },
      to: [{ email: report.email }],
      subject: 'Seu relatório BIO-IA™ Discovery',
      textContent: 'Seu relatório está em anexo. Veja o que suas respostas indicam, quais práticas você já desenvolveu e por onde pode avançar. Mayla de Oliveira Lemos',
      htmlContent: '<div lang="pt-BR" style="background:#f2f5f0;padding:24px;color:#12343f;font:16px/1.5 Arial,sans-serif"><div style="margin:auto;max-width:560px;background:#fff;padding:24px;border-radius:14px"><strong>BIO-IA™ Discovery</strong><h1 style="font-size:25px">Seu relatório está pronto</h1><p>Veja o que suas respostas indicam, quais práticas você já desenvolveu e por onde pode avançar.</p><p>O PDF em anexo inclui recomendações e uma trilha de leitura de <em>Biologia da IA</em>.</p><p>Mayla de Oliveira Lemos</p></div></div>',
      attachment: [{ content: btoa(binary), name: 'BIO-IA-Discovery.pdf' }],
      headers: { idempotencyKey: id },
      tags: ['discovery-' + id],
    });
    if (response.ok) {
      const receipt = await response.json<{ messageId?: string }>();
      providerId = receipt.messageId ?? null;
      status = 'accepted';
    } else if (response.status === 429 && report.attempts < 3) {
      status = 'queued';
    } else if (response.status < 500 && response.status !== 408 && response.status !== 409) {
      const error = await response.json<{ code?: string }>().catch(() => null);
      if (error?.code !== 'duplicate_parameter') status = 'failed';
    }
  } catch {
    // A timeout can occur after acceptance. Wait for provider evidence before retrying.
  }
  await env.DB.prepare(`UPDATE discover_reports SET status=?, updated_at=?, provider_id=COALESCE(provider_id,?)
    WHERE id=? AND status='sending'`).bind(status, epoch(), providerId, id).run();
}

async function reconcileDeliveries(env: Env) {
  const now = epoch();
  const { results } = await env.DB.prepare(`SELECT id, email, provider_id FROM discover_reports
    WHERE status='accepted' AND provider_id IS NOT NULL AND updated_at<=? AND created_at>=?
    ORDER BY updated_at LIMIT 8`)
    .bind(now - 90, now - 6 * 86400).all<{ id: string; email: string; provider_id: string }>();
  await Promise.all(results.map(async ({ id, email, provider_id }) => {
    const filters = new URLSearchParams({ messageId: provider_id, email, days: '7', limit: '100' });
    let status = 'accepted';
    try {
      const response = await brevo(env, 'smtp/statistics/events?' + filters.toString(), undefined);
      if (response.ok) {
        const { events } = await response.json<{ events?: { messageId?: string; email?: string; event?: string }[] }>();
        const matches = (events ?? []).filter(event =>
          event.messageId === provider_id && event.email?.toLowerCase() === email.toLowerCase());
        if (matches.some(event => event.event === 'delivered')) status = 'delivered';
        else if (matches.some(event => deliveryStatus(event.event) === 'failed')) status = 'failed';
      }
    } catch {
      // The next scheduled run can query again. A lookup failure never confirms delivery.
    }
    await env.DB.prepare(`UPDATE discover_reports SET status=?, updated_at=?
      WHERE id=? AND status='accepted' AND provider_id=?`).bind(status, now, id, provider_id).run();
  }));
}

function deliveryStatus(event: unknown) {
  if (event === 'delivered') return 'delivered';
  return ['hard_bounce', 'hardBounce', 'blocked', 'invalid', 'error'].some(value => value === event)
    ? 'failed' : null;
}

export async function dispatchDiscovery(env: Env) {
  if (env.DISCOVER_REPORTS_ENABLED !== 'true') return;
  await env.DB.prepare("UPDATE discover_reports SET status='uncertain',updated_at=? WHERE status='sending' AND updated_at<?")
    .bind(epoch(), epoch() - 120).run();
  const { results } = await env.DB.prepare("SELECT id FROM discover_reports WHERE status='queued' AND updated_at<=? ORDER BY created_at LIMIT 8")
    .bind(epoch() - 60).all<{ id: string }>();
  await Promise.all(results.map(({ id }) => sendDiscovery(env, id)));
  if (env.MODE !== 'producao' && env.BREVO_KEY) await reconcileDeliveries(env);
}

export async function discoveryDeliveryEvent(request: Request, env: Env) {
  const secret = env.BREVO_DISCOVER_WEBHOOK_SECRET;
  if (!secret || secret.length < 32 || !await equalSecret(request.headers.get('Authorization') ?? '', 'Bearer ' + secret))
    throw new HttpError(403, 'Acesso restrito.');
  const event = await body(request);
  const providerId = event['message-id'];
  const tags = Array.isArray(event.tags) ? event.tags : [event.tag];
  const tag = tags.find(value => typeof value === 'string' && value.startsWith('discovery-'));
  const id = typeof tag === 'string' ? tag.slice('discovery-'.length) : '';
  const status = deliveryStatus(event.event);
  if (status && uuid.test(id) && validEmail(event.email) && typeof providerId === 'string' && providerId.length <= 255) {
    await env.DB.prepare(`UPDATE discover_reports SET status=?, updated_at=?, provider_id=COALESCE(provider_id,?)
      WHERE id=? AND email=? AND status IN ('sending','accepted','uncertain','failed')
      AND (provider_id IS NULL OR provider_id=?)`)
      .bind(status, epoch(), providerId, id, event.email.toLowerCase(), providerId).run();
  }
  return json({ ok: true });
}
