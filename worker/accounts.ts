import { adminIdentity, body, epoch, HttpError, json, rateLimit, sameOrigin, validEmail } from './core';
import type { Env } from './core';
import { adminDiscoveryReports } from './discover';
import { intelligenceEnabled, intelligenceRoute } from './intelligence';
import { brevo } from './providers';
import { canAdministerDiscovery } from './discovery-access';

type Role = 'admin' | 'member';
type Account = { id: string; name: string; email: string; role: Role };
type Credentials = Account & { salt: string; password_hash: string; verified_at: number | null };
const cookieName = '__Host-bioia_session';
const sessionSeconds = 8 * 60 * 60;
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer | Uint8Array) =>
  Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const random = (length: number) => hex(crypto.getRandomValues(new Uint8Array(length)));
const digest = async (value: string) => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

async function passwordHash(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100_000,
  }, key, 256));
}

function sameHash(a: string, b: string) {
  let difference = a.length ^ b.length;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

function sessionToken(request: Request) {
  return request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-bioia_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function withCookie(payload: unknown, token: string, age: number) {
  const response = json(payload);
  response.headers.set('Set-Cookie', `${cookieName}=${token}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`);
  return response;
}

async function currentAccount(request: Request, env: Env) {
  const token = sessionToken(request);
  if (!token) return null;
  const account = await env.DB.prepare(`SELECT a.id,a.name,a.email,a.role FROM member_sessions s
    JOIN member_accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>? AND a.verified_at IS NOT NULL`)
    .bind(await digest(token), epoch()).first<Account>();
  if (account && !canAdministerDiscovery(account.email)) account.role = 'member';
  return account;
}

type Purpose = 'verify-email' | 'reset-password';

async function sendAccountLink(env: Env, account: Pick<Account, 'id' | 'email'>, purpose: Purpose) {
  if (!env.SITE_ORIGIN || !env.BREVO_KEY || !validEmail(env.BREVO_SENDER))
    throw new HttpError(503, 'Envio de e-mail temporariamente indisponível.');
  const token = random(32);
  const hash = await digest(token);
  await env.DB.prepare(`INSERT INTO member_email_actions VALUES (?,?,?,?)
    ON CONFLICT(account_id,purpose) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at`)
    .bind(hash, account.id, purpose, epoch() + 1800).run();

  const link = new URL('/conta/', env.SITE_ORIGIN);
  link.hash = new URLSearchParams({ action: purpose, token }).toString();
  const verify = purpose === 'verify-email';
  const sent = await brevo(env, 'smtp/email', {
    sender: { name: 'BIO-IA™', email: env.BREVO_SENDER },
    to: [{ email: account.email }],
    subject: verify ? 'Confirme seu e-mail no BIO-IA™' : 'Redefina sua senha no BIO-IA™',
    textContent: `Use este link em até 30 minutos: ${link.href}\nSe você não solicitou esta ação, ignore esta mensagem.`,
  });
  if (!sent.ok) {
    await env.DB.prepare('DELETE FROM member_email_actions WHERE token_hash=?').bind(hash).run();
    throw new HttpError(503, 'Envio de e-mail temporariamente indisponível.');
  }
}

async function completeEmailAction(request: Request, env: Env, purpose: Purpose) {
  await rateLimit(request, env, 'account-complete-email', 12);
  const { token, password } = await body(request);
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) ||
      typeof password !== 'string' || password.length < 12 || password.length > 128)
    throw new HttpError(400, 'Confira o link e informe uma senha de 12 a 128 caracteres.');
  const hash = await digest(token);
  const expired = () => new HttpError(400, 'Link inválido ou vencido. Solicite um novo.');
  const account = await env.DB.prepare(`SELECT a.id,a.salt,a.password_hash FROM member_email_actions t
    JOIN member_accounts a ON a.id=t.account_id WHERE t.token_hash=? AND t.purpose=? AND t.expires_at>?`)
    .bind(hash, purpose, epoch()).first<Pick<Credentials, 'id' | 'salt' | 'password_hash'>>();
  if (!account) throw expired();
  const verify = purpose === 'verify-email';
  const salt = verify ? account.salt : random(16);
  const credential = await passwordHash(password, salt);
  if (verify && !sameHash(credential, account.password_hash))
    throw new HttpError(400, 'Use a senha que você escolheu durante o cadastro.');
  const now = epoch();
  const pending = 'EXISTS (SELECT 1 FROM member_email_actions WHERE token_hash=? AND purpose=? AND account_id=? AND expires_at>?)';
  const update = verify
    ? env.DB.prepare(`UPDATE member_accounts SET verified_at=? WHERE id=? AND verified_at IS NULL AND ${pending}`)
      .bind(now, account.id, hash, purpose, account.id, now)
    : env.DB.prepare(`UPDATE member_accounts SET salt=?,password_hash=? WHERE id=? AND verified_at IS NOT NULL AND ${pending}`)
      .bind(salt, credential, account.id, hash, purpose, account.id, now);
  const statements = [update];
  if (!verify) statements.push(env.DB.prepare('DELETE FROM member_sessions WHERE account_id=? AND changes()=1').bind(account.id));
  statements.push(env.DB.prepare('DELETE FROM member_email_actions WHERE token_hash=?').bind(hash));
  const [result] = await env.DB.batch(statements);
  if (result.meta.changes !== 1) throw expired();
  return withCookie({ ok: true }, '', 0);
}

async function requestEmailAction(request: Request, env: Env, route: string) {
  await rateLimit(request, env, 'account-' + route, 5);
  const { email, password } = await body(request);
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!validEmail(address)) throw new HttpError(400, 'Informe um e-mail válido.');
  const account = await env.DB.prepare('SELECT id,email,salt,password_hash,verified_at FROM member_accounts WHERE email=?')
    .bind(address).first<Credentials>();
  if (route === 'request-reset') {
    if (account?.verified_at) {
      try { await sendAccountLink(env, account, 'reset-password'); } catch { /* Resposta uniforme. */ }
    }
    return json({ ok: true });
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 128)
    throw new HttpError(400, 'Informe a senha escolhida no cadastro.');
  const hash = await passwordHash(password, account?.salt ?? '00000000000000000000000000000000');
  if (account && !account.verified_at && sameHash(hash, account.password_hash))
    await sendAccountLink(env, account, 'verify-email');
  return json({ ok: true });
}

export async function accountRoute(request: Request, env: Env, url: URL) {
  const route = url.pathname.slice('/api/account/'.length);
  if (route.startsWith('intelligence/')) {
    if (!intelligenceEnabled(env)) throw new HttpError(404, 'Operação não encontrada.');
    const account = await currentAccount(request, env);
    if (!account) throw new HttpError(401, 'Entre na sua conta.');
    return intelligenceRoute(request, env, route, account.id, account.role === 'admin');
  }
  if (request.method === 'GET' && route === 'session') {
    return json({ account: await currentAccount(request, env), intelligencePreview: intelligenceEnabled(env) });
  }
  if (request.method === 'GET' && route === 'orders') {
    const account = await currentAccount(request, env);
    if (!account) throw new HttpError(401, 'Entre na sua conta.');
    const { results } = await env.DB.prepare(`SELECT id,product,payment_status,delivery_status,created_at
      FROM orders WHERE email=? ORDER BY created_at DESC,id DESC LIMIT 50`)
      .bind(account.email).all();
    return json({ orders: results });
  }
  if (request.method === 'GET' && (route === 'overview' || route === 'reports')) {
    const account = await currentAccount(request, env);
    if (!account) throw new HttpError(401, 'Entre na sua conta.');
    if (account.role !== 'admin') throw new HttpError(403, 'Acesso administrativo restrito.');
    if (route === 'reports') return adminDiscoveryReports(url, env);
    const days = Number(url.searchParams.get('days') ?? 30);
    if (![7, 30, 90].includes(days)) throw new HttpError(400, 'Período inválido.');
    const [usage, discovery] = await env.DB.batch([
      env.DB.prepare(`SELECT day,path,event,total FROM site_usage_daily
        WHERE day>=date('now','-3 hours',?) ORDER BY day DESC,path,event`).bind(`-${days - 1} days`),
      env.DB.prepare(`SELECT track,COUNT(*) AS reports,COUNT(DISTINCT lower(trim(email))) AS people
        FROM discover_reports WHERE created_at>=unixepoch(date('now','-3 hours',?),'+3 hours')
        GROUP BY track`).bind(`-${days - 1} days`),
    ]);
    return json({ usage: usage.results, discovery: discovery.results });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  if (route === 'logout') {
    const token = sessionToken(request);
    if (token) await env.DB.prepare('DELETE FROM member_sessions WHERE token_hash=?').bind(await digest(token)).run();
    return withCookie({ ok: true }, '', 0);
  }
  if (route === 'activate-admin') {
    const account = await currentAccount(request, env);
    if (!account) throw new HttpError(401, 'Entre na sua conta.');
    const identity = await adminIdentity(request, env);
    if (!canAdministerDiscovery(account.email) || identity.email?.trim().toLowerCase() !== account.email)
      throw new HttpError(403, 'Acesso administrativo restrito.');
    await env.DB.prepare("UPDATE member_accounts SET role='admin' WHERE id=?").bind(account.id).run();
    return json({ ok: true });
  }
  if (route === 'verify-email' || route === 'reset-password') return completeEmailAction(request, env, route);
  if (route === 'request-reset' || route === 'resend-verification') return requestEmailAction(request, env, route);
  if (route !== 'register' && route !== 'login') throw new HttpError(404, 'Operação não encontrada.');
  await rateLimit(request, env, 'account-' + route, route === 'register' ? 5 : 12);
  const input = await body(request);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  if (!validEmail(email) || password.length > 128 || password.length < 12)
    throw new HttpError(400, 'Informe um e-mail válido e uma senha de 12 a 128 caracteres.');
  if (route === 'register') {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (name.length < 2 || name.length > 100 || input.privacy !== true)
      throw new HttpError(400, 'Informe seu nome e confirme a política de privacidade.');
    const salt = random(16);
    const id = crypto.randomUUID();
    const result = await env.DB.prepare(`INSERT INTO member_accounts (id,name,email,salt,password_hash,created_at)
      VALUES (?,?,?,?,?,?) ON CONFLICT(email) DO NOTHING`)
      .bind(id, name, email, salt, await passwordHash(password, salt), epoch()).run();
    if (result.meta.changes !== 1) throw new HttpError(409, 'Não foi possível criar a conta. Se já tem cadastro, entre.');
    await sendAccountLink(env, { id, email }, 'verify-email');
    return json({ ok: true }, 201);
  }
  const account = await env.DB.prepare('SELECT id,salt,password_hash,verified_at FROM member_accounts WHERE email=?')
    .bind(email).first<Credentials>();
  const candidate = await passwordHash(password, account?.salt ?? '00000000000000000000000000000000');
  if (!account || !sameHash(candidate, account.password_hash)) throw new HttpError(401, 'E-mail ou senha incorretos.');
  if (!account.verified_at) throw new HttpError(403, 'Confirme seu e-mail antes de entrar. Você pode solicitar um novo link.');
  const token = random(32);
  const previous = sessionToken(request);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM member_sessions WHERE expires_at<=? OR token_hash=?')
      .bind(epoch(), previous ? await digest(previous) : ''),
    env.DB.prepare('INSERT INTO member_sessions VALUES (?,?,?)')
      .bind(await digest(token), account.id, epoch() + sessionSeconds),
  ]);
  return withCookie({ ok: true }, token, sessionSeconds);
}

const publicPages = new Set(['/', '/livro/', '/diagnostico/', '/discover/', '/toolkit/', '/autora/', '/faq/', '/privacidade/']);
const features = new Set(['diagnostico', 'livro', 'toolkit', 'autora', 'faq']);
export async function recordSiteUsage(request: Request, env: Env) {
  sameOrigin(request, env);
  await rateLimit(request, env, 'site-usage', 120);
  const { path, event } = await body(request);
  if (typeof path !== 'string' || !publicPages.has(path) || typeof event !== 'string' ||
      (event !== 'view' && !features.has(event))) throw new HttpError(400, 'Métrica inválida.');
  await env.DB.prepare(`INSERT INTO site_usage_daily VALUES (date('now','-3 hours'),?,?,1)
    ON CONFLICT(day,path,event) DO UPDATE SET total=total+1`).bind(path, event).run();
  return new Response(null, { status: 204 });
}
