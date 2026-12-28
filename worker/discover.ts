import { approvedQuestionnaire, tracks, validBank } from '../src/discover/content';
import { browserEvents } from '../src/discover/events';
import { evaluate, validateAnswers } from '../src/discover/scoring';
import { body, epoch, equalSecret, hash, HttpError, json, rateLimit, sign, uuid, validEmail } from './core';
import type { Env } from './core';
import { reportPdf, sendDiscovery } from './discover-delivery';
import { discoverPdf } from './discover-pdf';
import { brevo } from './providers';
import { monitoringDays } from './discover-monitoring';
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

function canCollect(request: Request, env: Env) {
  return (
    versionReady() &&
    !!env.TURNSTILE_SECRET &&
    !!env.PRIVACY_VERSION &&
    (env.RATE_SECRET?.length ?? 0) >= 32 &&
    (env.MODE !== 'producao' || publishedPolicies(request, env).privacy)
  );
}

function canSend(request: Request, env: Env) {
  return canCollect(request, env) && !!env.BREVO_KEY && validEmail(env.BREVO_SENDER);
}

function phoneRequired(env: Env) {
  return env.DISCOVER_PHONE_REQUIRED === 'true';
}

function canVerifyPhone(env: Env) {
  return !!env.BREVO_KEY && /^[A-Za-z0-9]{3,11}$/.test(env.BREVO_SMS_SENDER ?? '');
}

type Contact = { name: string; email: string; track: string; whatsapp: string | null; contactConsent: boolean };
type PhoneChallenge = { phone_key: string; code_hash: string; contact: string; expires_at: number };

async function sendPhoneCode(env: Env, contact: Contact) {
  if (!canVerifyPhone(env)) throw new HttpError(503, 'Verificação de celular indisponível.');
  const phone = contact.whatsapp;
  if (!phone || !/^\+55[1-9]\d9\d{8}$/.test(phone))
    throw new HttpError(400, 'Informe um celular brasileiro com DDD.');
  const phoneKey = await sign(env.RATE_SECRET!, 'discovery-phone:' + phone);
  const now = epoch();
  const limited = await env.DB.prepare(`INSERT INTO rate_limits VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits`)
    .bind('discover-sms:' + phoneKey + ':' + Math.floor(now / 3600), (Math.floor(now / 3600) + 1) * 3600)
    .first<{ hits: number }>();
  if (!limited || limited.hits > 3) throw new HttpError(429, 'Aguarde antes de solicitar outro código.');
  const id = crypto.randomUUID();
  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  const codeHash = await sign(env.RATE_SECRET!, 'discovery-sms:' + id + ':' + code);
  await env.DB.prepare('INSERT INTO discover_phone_challenges (id,phone_key,code_hash,contact,expires_at) VALUES (?,?,?,?,?)')
    .bind(id, phoneKey, codeHash, JSON.stringify(contact), now + 600).run();
  try {
    const sent = await brevo(env, 'transactionalSMS/sms', {
      sender: env.BREVO_SMS_SENDER, recipient: phone, type: 'transactional',
      content: 'BIO-IA Discovery: seu codigo de confirmacao e ' + code + '. Valido por 10 minutos.',
    });
    if (!sent.ok) throw new Error('sms_rejected');
  } catch {
    await env.DB.prepare('DELETE FROM discover_phone_challenges WHERE id=?').bind(id).run();
    throw new HttpError(502, 'O código não pôde ser enviado. Tente novamente.');
  }
  return json({ challengeId: id });
}

async function saveContact(env: Env, contact: Contact) {
  const saved = await env.DB.prepare(
    `INSERT INTO discover_leads (email,name,whatsapp,consent_version,consent_at,contact_allowed)
    VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING`,
  ).bind(contact.email, contact.name, contact.whatsapp, env.PRIVACY_VERSION, epoch(), Number(contact.contactConsent)).run();
  if (saved.meta.changes) await increment(env, 'lead_registered', contact.track, 0).catch(() => {});
}

export async function verifyDiscoverPhone(request: Request, env: Env) {
  if (!phoneRequired(env) || !canCollect(request, env)) throw new HttpError(503, 'Verificação indisponível.');
  await rateLimit(request, env, 'discover-phone-check', 15);
  const { challengeId, code } = await body(request);
  if (typeof challengeId !== 'string' || !uuid.test(challengeId) || typeof code !== 'string' || !/^\d{6}$/.test(code))
    throw new HttpError(400, 'Informe o código de seis dígitos.');
  const now = epoch();
  const challenge = await env.DB.prepare(`UPDATE discover_phone_challenges SET checks=checks+1
    WHERE id=? AND expires_at>? AND checks<5 AND consumed=0
    RETURNING phone_key,code_hash,contact,expires_at`).bind(challengeId, now).first<PhoneChallenge>();
  if (!challenge || !await equalSecret(challenge.code_hash, await sign(env.RATE_SECRET!, 'discovery-sms:' + challengeId + ':' + code)))
    throw new HttpError(400, 'Código inválido ou expirado.');
  const contact = JSON.parse(challenge.contact) as Contact;
  const used = await env.DB.prepare('SELECT COUNT(*) AS total FROM discover_attempts WHERE phone_key=? AND track=?')
    .bind(challenge.phone_key, contact.track).first<{ total: number }>();
  if ((used?.total ?? 0) >= 2) throw new HttpError(409, 'Este celular já concluiu dois diagnósticos nesta modalidade.');
  const claim = await env.DB.prepare("UPDATE discover_phone_challenges SET consumed=1,contact='' WHERE id=? AND consumed=0")
    .bind(challengeId).run();
  if (!claim.meta.changes) throw new HttpError(409, 'Este código já foi usado.');
  await saveContact(env, contact);
  return json({ reportPass: await reportPass(env, contact.name, contact.email, contact.track, challenge.phone_key) });
}

const fingerprint = (answers: Record<string, string>) =>
  hash(JSON.stringify(Object.entries(answers).sort(([a], [b]) => a.localeCompare(b))));

const automatic = (env: Env) => env.DISCOVER_REPORTS_ENABLED === 'true';

function testRecipient(env: Env, email: string) {
  if (env.MODE !== 'producao' && email !== env.DISCOVER_TEST_EMAIL?.trim().toLowerCase())
    throw new HttpError(403, 'Use o e-mail autorizado para homologação.');
}

export async function completeDiscover(request: Request, env: Env, ctx?: ExecutionContext) {
  if (!bank || (!phoneRequired(env) && !automatic(env)) || !canCollect(request, env)) throw new HttpError(503, 'Diagnóstico indisponível.');
  await rateLimit(request, env, 'discover-complete', 15);
  const input = await body(request);
  const track = tracks.find(({ id }) => id === input.track);
  if (!track || input.version !== bank.version || typeof input.requestId !== 'string' ||
    !uuid.test(input.requestId) || !validateAnswers(input.answers, bank.items, track.id))
    throw new HttpError(400, 'Confira suas respostas.');
  const contact = await registeredContact(env, input.reportPass, track.id);
  if (automatic(env)) testRecipient(env, contact.email);
  if (phoneRequired(env) && !contact.phoneKey) throw new HttpError(403, 'Valide seu celular antes de concluir.');
  const outcome = evaluate(bank.items, track.id, input.answers);
  const phoneKey = phoneRequired(env) ? contact.phoneKey : undefined;
  const answerHash = phoneKey ? await fingerprint(input.answers) : null;
  const attemptStatement = phoneKey ? env.DB.prepare(`INSERT OR IGNORE INTO discover_attempts
    (id,phone_key,track,answer_hash,completed_at) SELECT ?,?,?,?,?
    WHERE (SELECT COUNT(*) FROM discover_attempts WHERE phone_key=? AND track=?)<2
    AND (? IS NULL OR EXISTS (SELECT 1 FROM discover_reports WHERE id=? AND grant_key=?))`) : null;
  if (!automatic(env)) {
    // Retain the existing phone-limited completion path when automatic reports are off.
    await env.DB.prepare(`INSERT OR IGNORE INTO discover_attempts (id,phone_key,track,answer_hash,completed_at)
      SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM discover_attempts WHERE phone_key=? AND track=?)<2`)
      .bind(input.requestId, phoneKey, track.id, answerHash, epoch(), phoneKey, track.id).run();
    const attempt = await env.DB.prepare('SELECT 1 FROM discover_attempts WHERE id=? AND phone_key=? AND track=? AND answer_hash=?')
      .bind(input.requestId, phoneKey, track.id, answerHash).first();
    if (!attempt) throw new HttpError(409, 'Este celular já concluiu dois diagnósticos nesta modalidade ou a tentativa mudou.');
    return json({ score: outcome.total, reportAvailable: canSend(request, env) });
  }
  const grant = await hash(String(input.reportPass));
  const answers = JSON.stringify(Object.fromEntries(Object.entries(input.answers).sort()));
  const scores = outcome.results.map(({ title, score }) => ({ title, score }));
  const id = input.requestId;
  const now = epoch();
  const insert = env.DB.prepare(`INSERT INTO discover_reports
    (id,grant_key,name,email,track,questionnaire_version,privacy_version,answers,scores,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE ? IS NULL OR (
      NOT EXISTS (SELECT 1 FROM discover_attempts WHERE id=?)
      AND (SELECT COUNT(*) FROM discover_attempts WHERE phone_key=? AND track=?)<2)
    ON CONFLICT DO NOTHING`)
    .bind(id, grant, contact.name, contact.email, track.id, bank.version, env.PRIVACY_VERSION, answers,
      JSON.stringify({ total: outcome.total, scores }), now, now, phoneKey ?? null, id, phoneKey ?? null, track.id);
  if (attemptStatement) {
    await env.DB.batch([insert, attemptStatement.bind(id, phoneKey, track.id, answerHash, now,
      phoneKey, track.id, grant, id, grant)]);
  } else await insert.run();
  const saved = await env.DB.prepare('SELECT status FROM discover_reports WHERE id=? AND grant_key=? AND answers=?')
    .bind(id, grant, answers).first<{ status: string }>();
  if (!saved) throw new HttpError(409, 'Já existe um resultado para este cadastro. Inicie um novo diagnóstico.');
  if (saved.status === 'queued' && ctx) ctx.waitUntil(sendDiscovery(env, id).catch(() => {}));
  return json({ score: outcome.total, scores, delivery: saved.status });
}

export async function downloadDiscovery(request: Request, env: Env) {
  if (!automatic(env) || !canCollect(request, env)) throw new HttpError(404, 'Relatório indisponível.');
  await rateLimit(request, env, 'discover-pdf', 15);
  const { requestId, reportPass, track } = await body(request);
  if (typeof requestId !== 'string' || !uuid.test(requestId) || typeof track !== 'string')
    throw new HttpError(400, 'Relatório inválido.');
  await registeredContact(env, reportPass, track);
  const row = await env.DB.prepare('SELECT * FROM discover_reports WHERE id=? AND grant_key=? AND track=?')
    .bind(requestId, await hash(String(reportPass)), track).first<Parameters<typeof reportPdf>[0]>();
  if (!row) throw new HttpError(404, 'Relatório indisponível.');
  const bytes = await reportPdf(row);
  return new Response(new Uint8Array(bytes), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="BIO-IA-Discovery.pdf"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });

}

export function reportSettings(request: Request, env: Env) {
  const available = canSend(request, env);
  return json({
    available,
    automatic: automatic(env),
    leads: canCollect(request, env) && (!phoneRequired(env) || canVerifyPhone(env)),
    phoneRequired: phoneRequired(env),
    marketing: available && Number.isSafeInteger(Number(env.BREVO_DISCOVER_LIST)) && Number(env.BREVO_DISCOVER_LIST) > 0,
    privacyVersion: canCollect(request, env) ? env.PRIVACY_VERSION : undefined,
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

async function reportPass(env: Env, name: string, email: string, track: string, phoneKey?: string) {
  const bytes = new TextEncoder().encode(JSON.stringify({ name, email, track, phoneKey, nonce: crypto.randomUUID(),
    privacyVersion: env.PRIVACY_VERSION, expires: epoch() + 7200 }));
  const payload = btoa(String.fromCharCode(...bytes));
  return payload + '.' + await sign(env.RATE_SECRET!, 'discover-report:' + payload);
}

async function registeredContact(env: Env, pass: unknown, track: string) {
  if (typeof pass !== 'string' || pass.length > 3000 || !/^[A-Za-z0-9+/=]+\.[a-f0-9]{64}$/.test(pass))
    throw new HttpError(400, 'Cadastro inválido para este relatório.');
  const [payload, signature] = pass.split('.');
  if (!await equalSecret(await sign(env.RATE_SECRET!, 'discover-report:' + payload), signature))
    throw new HttpError(400, 'Cadastro inválido para este relatório.');
  const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), c => c.charCodeAt(0)))) as {
    name: string; email: string; track: string; privacyVersion: string; expires: number; phoneKey?: string;
  };
  if (data.expires <= epoch() || data.track !== track || data.privacyVersion !== env.PRIVACY_VERSION)
    throw new HttpError(409, 'Seu cadastro para este diagnóstico expirou. Abra o Discovery novamente.');
  return data;
}

export async function discoverLead(request: Request, env: Env) {
  if (!canCollect(request, env)) throw new HttpError(503, 'Cadastro indisponível.');
  await rateLimit(request, env, 'discover-lead', 5);
  const input = await body(request);
  if (input.privacyVersion !== env.PRIVACY_VERSION)
    throw new HttpError(409, 'Atualize a página antes de se cadastrar.');
  const track = tracks.find(({ id }) => id === input.track);
  if (
    !track ||
    typeof input.name !== 'string' || !input.name.trim() ||
    input.name.length > 100 || /[\x00-\x1f\x7f]/.test(input.name) ||
    !validEmail(input.email) ||
    typeof input.whatsapp !== 'string' || input.whatsapp.length > 24 ||
    !/^[+0-9 ().-]*$/.test(input.whatsapp) ||
    (input.registration === true ? typeof input.contactConsent !== 'boolean' : input.contactConsent !== true) ||
    typeof input.token !== 'string' || !input.token || input.token.length > 2048
  ) throw new HttpError(400, 'Confira os dados e autorize o contato para se cadastrar.');
  const phone = input.whatsapp.replace(/[^+0-9]/g, '');
  if (input.whatsapp.trim() && !/^(?:\+55|55)?[1-9][0-9][2-9][0-9]{7,8}$/.test(phone))
    throw new HttpError(400, 'Informe um WhatsApp brasileiro com DDD.');
  const whatsapp = phone ? '+55' + (phone.length > 11 ? phone.replace(/^\+?55/, '') : phone) : null;
  await ensureHuman(input.token, request, env);
  const contact = { name: input.name.trim(), email: input.email.toLowerCase(), track: track.id,
    whatsapp, contactConsent: input.contactConsent === true };
  if (automatic(env)) {
    if (input.registration !== true || input.reportConsent !== true)
      throw new HttpError(400, 'Autorize o tratamento dos dados para gerar e entregar o relatório.');
    testRecipient(env, contact.email);
  }
  if (phoneRequired(env)) {
    if (input.registration !== true) throw new HttpError(403, 'Use o cadastro com validação do celular.');
    return sendPhoneCode(env, contact);
  }
  await saveContact(env, contact);
  const pass = input.registration === true && (automatic(env) || canSend(request, env))
    ? await reportPass(env, input.name.trim(), input.email.toLowerCase(), track.id) : undefined;
  return json({ ok: true, reportPass: pass });
}

export async function discoverReport(request: Request, env: Env) {
  if (automatic(env)) throw new HttpError(409, 'O relatório é solicitado ao concluir o diagnóstico.');
  if (!bank || !canSend(request, env)) throw new HttpError(503, 'Envio de relatórios indisponível.');
  await rateLimit(request, env, 'discover-report', 5);
  const input = await body(request);
  const track = tracks.find(({ id }) => id === input.track);
  if (!track || input.version !== bank.version || input.privacyVersion !== env.PRIVACY_VERSION)
    throw new HttpError(409, 'Atualize a página antes de solicitar o relatório.');
  if (typeof input.requestId !== 'string' || !uuid.test(input.requestId) ||
      !validateAnswers(input.answers, bank.items, track.id) || typeof input.marketing !== 'boolean')
    throw new HttpError(400, 'Confira os dados informados.');
  const list = Number(env.BREVO_DISCOVER_LIST);
  if (input.marketing && (!Number.isSafeInteger(list) || list < 1)) {
    throw new HttpError(409, 'O cadastro de novidades está indisponível. Atualize a página.');
  }
  let name: string;
  let email: string;
  if (input.reportPass !== undefined) {
    if (input.marketing) throw new HttpError(400, 'O envio do relatório é separado do cadastro de novidades.');
    const contact = await registeredContact(env, input.reportPass, track.id);
    ({ name, email } = contact);
    if (phoneRequired(env)) {
      const completed = contact.phoneKey && await env.DB.prepare(
        'SELECT 1 FROM discover_attempts WHERE id=? AND phone_key=? AND track=? AND answer_hash=?',
      ).bind(input.requestId, contact.phoneKey, track.id, await fingerprint(input.answers)).first();
      if (!completed) throw new HttpError(403, 'Conclua o diagnóstico com seu celular verificado.');
    }
  } else {
    if (phoneRequired(env)) throw new HttpError(403, 'Valide seu celular antes de pedir o relatório.');
    if (typeof input.name !== 'string' || !input.name.trim() || input.name.length > 100 ||
      /[\x00-\x1f\x7f]/.test(input.name) || !validEmail(input.email) ||
      typeof input.token !== 'string' || !input.token || input.token.length > 2048)
      throw new HttpError(400, 'Confira os dados informados.');
    await ensureHuman(input.token, request, env);
    name = input.name.trim();
    email = input.email.toLowerCase();
  }
  const outcome = evaluate(bank.items, track.id, input.answers);
  const bytes = await discoverPdf(name, track.title, bank.version, outcome);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  await increment(env, 'report_request', track.id, 0).catch(() => {});
  const report = await brevo(env, 'smtp/email', {
    sender: { name: 'BIO-IA™', email: env.BREVO_SENDER },
    to: [{ email }],
    subject: 'Seu relatório BIO-IA™ Discovery',
    textContent: 'Seu resultado do BIO-IA™ Discovery está em anexo. Consulte a análise das três dimensões, as prioridades, os próximos passos e as indicações de leitura.',
    htmlContent: `<div lang="pt-BR" style="background:#f2f5f0;padding:24px 16px;color:#12343f;font:16px/1.55 Arial,sans-serif"><div style="max-width:560px;margin:auto;background:#fff;padding:24px;border-radius:14px"><p style="margin:0;color:#315d4e;font-weight:bold">BIO-IA™ Discovery</p><h1 style="margin:12px 0;font-size:26px">Seu relatório está pronto</h1><p>Abra o PDF em anexo para ver o que suas respostas indicam nas dimensões Base, Inteligência e Organização.</p><p>O relatório reúne prioridades, próximos passos e leituras para aprofundar seu diagnóstico.</p><p style="color:#405b55">Autoavaliação orientativa baseada nas suas respostas.</p></div></div>`,
    attachment: [{ content: btoa(binary), name: 'BIO-IA-Discovery.pdf' }],
    headers: { idempotencyKey: input.requestId },
  });
  if (!report.ok) {
    const receipt = await report.json<{ code?: string }>().catch(() => null);
    if (receipt?.code !== 'duplicate_parameter')
      throw new HttpError(502, 'O relatório não pôde ser enviado. Tente novamente.');
  }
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

export async function listDiscoverLeads(url: URL, env: Env) {
  const page = Number(url.searchParams.get('page') ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000)
    throw new HttpError(400, 'Página inválida.');
  const { results } = await env.DB.prepare(
    'SELECT name,email,whatsapp,consent_version,consent_at,contact_allowed FROM discover_leads ORDER BY consent_at DESC,email LIMIT 26 OFFSET ?',
  ).bind(page * 25).all();
  return json({ leads: results.slice(0, 25), more: results.length > 25 });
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

export async function adminDiscoveryReports(url: URL, env: Env) {
  const page = Number(url.searchParams.get('page') ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new HttpError(400, 'Página inválida.');
  const csv = url.pathname.endsWith('.csv');
  const columns = ['id', 'name', 'email', 'track', 'questionnaire_version', 'privacy_version', 'scores', 'status', 'created_at', 'updated_at'];
  const select = 'SELECT ' + columns.join(',') + ' FROM discover_reports';
  if (!csv) {
    const days = monitoringDays(url.searchParams.get('days'));
    const filter = days === null ? '' : " WHERE created_at>=unixepoch(date('now','-3 hours',?),'+3 hours')";
    const bindings = days === null ? [page * 25] : [`-${days - 1} days`,page * 25];
    const { results } = await env.DB.prepare(select + filter + ' ORDER BY created_at DESC,id DESC LIMIT 26 OFFSET ?')
      .bind(...bindings).all();
    return json({ reports: results.slice(0, 25), more: results.length > 25 });
  }
  const encode = (value: unknown) => {
    const text = String(value ?? '');
    return '"' + (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
  };
  const encoder = new TextEncoder();
  const cutoff = epoch();
  let cursor = '';
  let header = true;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (header) {
        header = false;
        controller.enqueue(encoder.encode('\uFEFF' + columns.join(',') + '\r\n'));
        return;
      }
      const { results } = await env.DB.prepare(select + ' WHERE id>? AND created_at<=? ORDER BY id LIMIT 250')
        .bind(cursor, cutoff).all<Record<string, unknown>>();
      if (!results.length) return controller.close();
      cursor = String(results[results.length - 1].id);
      controller.enqueue(encoder.encode(results.map(row => columns.map(key => encode(row[key])).join(',')).join('\r\n') + '\r\n'));
    },
  });
  return new Response(stream, { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="bio-ia-discovery.csv"',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
}
