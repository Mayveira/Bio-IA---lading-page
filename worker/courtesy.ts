import { body, epoch, hash, HttpError, json, rateLimit, sameOrigin, sign, uuid, validEmail } from './core';
import type { Env } from './core';
import { brevo } from './providers';
import { courtesyPdf } from './courtesy-pdf';

const route = '/api/admin/cortesia/exemplares';
const lifetime = 7 * 86400;
const serialPattern = /^BIO-\d{2}(?:-[A-F0-9]{4}){3}$/;
type Copy = {
  id: string; recipient: string; email: string; serial: string; created_at: number;
  object_key: string; expires_at: number; revision: number; revoked_at: number | null; request_hash: string; protection_version: number;
};

export function requireCourtesyOwner(env: Env, email: string | undefined) {
  const owner = env.COURTESY_OWNER_EMAIL?.trim().toLowerCase();
  if (!owner || email?.toLowerCase() !== owner) throw new HttpError(404, 'Operação não encontrada.');
}

function record(row: Copy) {
  return {
    serial: row.serial, recipient: row.recipient, email: row.email, createdAt: row.created_at,
    expiresAt: row.expires_at, status: row.revoked_at ? 'revogado' : row.expires_at <= epoch() ? 'expirado' : 'ativo',
  };
}

const accessToken = (secret: string, row: Pick<Copy, 'id' | 'revision'>) =>
  sign(secret, 'courtesy:' + row.id + ':' + row.revision);

async function accessLink(env: Env, row: Copy) {
  const token = await accessToken(env.DOWNLOAD_SECRET!, row);
  return new URL('/presente/#' + token, env.SITE_ORIGIN).href;
}

export async function courtesyAdmin(request: Request, env: Env, url: URL, actor: { email?: string; subject: string }) {
  requireCourtesyOwner(env, actor.email);
  if (!env.DOWNLOAD_SECRET || !env.SITE_ORIGIN) throw new HttpError(503, 'Cortesia indisponível.');
  if (request.method === 'GET' && url.pathname === route) {
    if (!url.searchParams.has('serie')) {
      const page = Number(url.searchParams.get('page') ?? 0);
      if (!Number.isSafeInteger(page) || page < 0 || page > 10000)
        throw new HttpError(400, 'Página inválida.');
      const { results } = await env.DB.prepare(
        'SELECT * FROM courtesy_copies ORDER BY created_at DESC, id DESC LIMIT 21 OFFSET ?',
      ).bind(page * 20).all<Copy>();
      return json({ copies: results.slice(0, 20).map(record), more: results.length > 20 });
    }
    const serial = url.searchParams.get('serie')?.trim().toUpperCase();
    if (!serial || !serialPattern.test(serial)) throw new HttpError(400, 'Informe um número de série válido.');
    const row = await env.DB.prepare('SELECT * FROM courtesy_copies WHERE serial=?').bind(serial).first<Copy>();
    if (!row) throw new HttpError(404, 'Exemplar não encontrado.');
    return json(record(row));
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  await rateLimit(request, env, 'courtesy-admin', 15);
  if (url.pathname === route) {
    const input = await body(request);
    const id = input.id;
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const message = typeof input.message === 'string' ? input.message.trim().replace(/\r\n?/g, '\n') : '';
    if (typeof id !== 'string' || !uuid.test(id) || !name || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name)
      || !validEmail(email) || message.length > 600 || message.split('\n').length > 15
      || /[\u0000-\u0009\u000b-\u001f\u007f]/.test(message)) {
      throw new HttpError(400, 'Confira o nome, o e-mail e a dedicatória (até 600 caracteres e 15 linhas).');
    }
    const dedication = message || 'É com alegria que compartilho com você uma obra muito especial da minha trajetória. Que esta leitura inspire descobertas, conexões e novas perspectivas.';
    const requestHash = await hash(JSON.stringify([name, email, message]));
    const existing = await env.DB.prepare('SELECT * FROM courtesy_copies WHERE id=?').bind(id).first<Copy>();
    if (existing) {
      if (existing.request_hash !== requestHash || record(existing).status !== 'ativo') {
        throw new HttpError(409, 'A emissão foi alterada ou encerrada. Consulte o exemplar pelo número de série.');
      }
      return json({ ...record(existing), url: await accessLink(env, existing) });
    }
    const book = env.BOOK_KEY ? await env.BOOKS.get(env.BOOK_KEY) : null;
    if (!book || book.size > 8_000_000) throw new HttpError(503, 'Original ausente ou acima do limite de 8 MB.');
    const now = epoch();
    const digits = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    const serial = 'BIO-' + new Date(now * 1000).getUTCFullYear().toString().slice(-2) + '-' + digits.match(/.{4}/g)!.join('-');
    const objectKey = 'courtesies/' + crypto.randomUUID() + '.pdf';
    const token = await accessToken(env.DOWNLOAD_SECRET, { id, revision: 1 });
    let pdf: Uint8Array;
    try {
      pdf = await courtesyPdf(await book.arrayBuffer(), name, serial, dedication);
    } catch {
      throw new HttpError(422, 'O PDF original não pôde ser personalizado.');
    }
    await env.BOOKS.put(objectKey, pdf);
    const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO courtesy_copies
      (id,serial,recipient,email,request_hash,object_key,issuer,created_at,expires_at,token_hash,protection_version)
      VALUES (?,?,?,?,?,?,?,?,?,?,1)`)
      .bind(id, serial, name, email, requestHash, objectKey, actor.subject, now, now + lifetime, await hash(token)).run();
    if (!inserted.meta.changes) await env.BOOKS.delete(objectKey);
    const saved = await env.DB.prepare('SELECT * FROM courtesy_copies WHERE id=?').bind(id).first<Copy>();
    if (!saved || saved.request_hash !== requestHash || record(saved).status !== 'ativo') {
      throw new HttpError(409, 'Emissão em conflito. Consulte o registro antes de tentar novamente.');
    }
    return json({ ...record(saved), url: await accessLink(env, saved) }, inserted.meta.changes ? 201 : 200);
  }

  const parts = url.pathname.slice(route.length).split('/');
  const [, serial, action] = parts;
  if (parts.length !== 3 || !serialPattern.test(serial) || !['renovar', 'revogar'].includes(action)) {
    throw new HttpError(404, 'Operação não encontrada.');
  }
  const row = await env.DB.prepare('SELECT * FROM courtesy_copies WHERE serial=?').bind(serial).first<Copy>();
  if (!row || row.revoked_at) throw new HttpError(404, 'Exemplar indisponível.');
  if (action === 'renovar' && row.protection_version !== 1)
    throw new HttpError(409, 'Emita um novo exemplar para aplicar a proteção atual.');
  const now = epoch();
  const revision = row.revision + 1;
  const next = action === 'revogar' ? { ...row, revoked_at: now, revision } : { ...row, expires_at: now + lifetime, revision };
  const token = await accessToken(env.DOWNLOAD_SECRET, next);
  const changed = await env.DB.prepare(`UPDATE courtesy_copies SET expires_at=?, revision=?, token_hash=?, revoked_at=?
    WHERE id=? AND revision=? AND revoked_at IS NULL`)
    .bind(next.expires_at, revision, await hash(token), next.revoked_at, row.id, row.revision).run();
  if (!changed.meta.changes) throw new HttpError(409, 'Exemplar alterado. Consulte novamente.');
  return json({ ...record(next), ...(action === 'renovar' ? { url: await accessLink(env, next) } : {}) });
}

async function activeCopy(env: Env, token: unknown, email: string) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
    throw new HttpError(404, 'Link indisponível.');
  const item = await env.DB.prepare(`SELECT serial,object_key FROM courtesy_copies
    WHERE token_hash=? AND lower(email)=? AND expires_at>? AND revoked_at IS NULL AND protection_version=1`)
    .bind(await hash(token), email, epoch()).first<Pick<Copy, 'serial' | 'object_key'>>();
  if (!item) throw new HttpError(404, 'Verifique o e-mail. O link também pode ter expirado ou sido revogado.');
  return item;
}

export async function courtesyDownload(env: Env, token: string, email: string) {
  const item = await activeCopy(env, token, email);
  const pdf = await env.BOOKS.get(item.object_key);
  if (!pdf) throw new HttpError(404, 'Exemplar indisponível.');
  return new Response(pdf.body, { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="biologia-da-ia-' + item.serial + '.pdf"',
    'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex',
  } });
}

type ChristmasInvite = {
  id: string;
  email: string;
  issuer: string;
  expires_at: number;
  sent_at: number | null;
};

function christmasSettings(env: Env) {
  const { DOWNLOAD_SECRET: secret, CHRISTMAS_BOOK_KEY: bookKey, SITE_ORIGIN: origin, BREVO_SENDER: sender } = env;
  if (!secret || secret.length < 32 || !bookKey || !origin || !validEmail(sender) || !env.BREVO_KEY)
    throw new HttpError(503, 'O presente ainda não está disponível.');
  return { secret, bookKey, origin, sender };
}

export async function christmasInvite(request: Request, env: Env, actor: { email?: string; subject: string }) {
  requireCourtesyOwner(env, actor.email);
  sameOrigin(request, env);
  const { origin } = christmasSettings(env);
  await rateLimit(request, env, 'christmas-invite', 15);
  const { email: address } = await body(request);
  const email = typeof address === 'string' ? address.trim().toLowerCase() : '';
  if (!validEmail(email)) throw new HttpError(400, 'Informe o e-mail do convidado.');
  const id = crypto.randomUUID();
  const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
  await env.DB.prepare('INSERT INTO christmas_invites (id,token_hash,email,issuer,expires_at) VALUES (?,?,?,?,?)')
    .bind(id, await hash(token), email, actor.subject, epoch() + lifetime).run();
  return json({ url: new URL('/presente/natal/#' + token, origin).href }, 201);
}

function validCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  return [9, 10].every(length => {
    const total = [...cpf.slice(0, length)].reduce((sum, digit, index) => sum + Number(digit) * (length + 1 - index), 0);
    return ((total * 10) % 11) % 10 === Number(cpf[length]);
  });
}

export async function christmasRedeem(request: Request, env: Env) {
  const { secret, bookKey, origin, sender } = christmasSettings(env);
  await rateLimit(request, env, 'christmas-redeem', 8);
  const input = await body(request);
  const token = input.token;
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new HttpError(404, 'Convite indisponível.');
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const cpf = typeof input.cpf === 'string' ? input.cpf.replace(/[.\s-]/g, '') : '';
  const whatsapp = typeof input.whatsapp === 'string' ? input.whatsapp.replace(/[()+\s-]/g, '') : '';
  if (name.length < 2 || name.length > 100 || /[\u0000-\u001f\u007f]/.test(name) ||
    !validEmail(email) || !validCpf(cpf) || !/^(?:55)?[1-9]\d{9,10}$/.test(whatsapp) || input.accepted !== true)
    throw new HttpError(400, 'Confira o nome, o CPF, o WhatsApp, o e-mail e o aceite.');
  const now = epoch();
  const invite = await env.DB.prepare(
    'SELECT id,email,issuer,expires_at,sent_at FROM christmas_invites WHERE token_hash=? AND expires_at>?',
  ).bind(await hash(token), now).first<ChristmasInvite>();
  if (!invite || invite.email !== email) throw new HttpError(404, 'Convite inválido para este e-mail ou expirado.');
  if (invite.sent_at) return json({ ok: true });
  const claim = now + 120;
  const locked = await env.DB.prepare(
    'UPDATE christmas_invites SET lease_until=? WHERE id=? AND lease_until<=? AND sent_at IS NULL',
  ).bind(claim, invite.id, now).run();
  if (!locked.meta.changes) throw new HttpError(409, 'Estamos preparando seu exemplar. Aguarde alguns instantes.');
  const copyToken = await accessToken(secret, { id: invite.id, revision: 1 });
  const message = 'Desejo a você e à sua família um Feliz Natal, com saúde, paz e bons momentos juntos. É uma alegria compartilhar Biologia da IA com você.';
  try {
    const requestHash = await sign(secret, JSON.stringify(['christmas', invite.id, name, email, cpf, whatsapp]));
    const existing = await env.DB.prepare('SELECT * FROM courtesy_copies WHERE id=?').bind(invite.id).first<Copy>();
    if (existing) {
      if (existing.request_hash !== requestHash || record(existing).status !== 'ativo' || existing.revision !== 1 || existing.protection_version !== 1)
        throw new HttpError(409, 'Confira os dados usados no primeiro envio ou peça um novo convite.');
    } else {
      const book = await env.BOOKS.get(bookKey);
      if (!book || book.size > 8_000_000) throw new HttpError(503, 'O exemplar está temporariamente indisponível.');
      const serial = 'BIO-' + new Date(now * 1000).getUTCFullYear().toString().slice(-2) +
        '-' + invite.id.replaceAll('-', '').slice(0, 12).toUpperCase().match(/.{4}/g)!.join('-');
      const objectKey = 'courtesies/christmas/' + invite.id + '.pdf';
      const pdf = await courtesyPdf(await book.arrayBuffer(), name, serial, message);
      await env.BOOKS.put(objectKey, pdf);
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO courtesy_copies
          (id,serial,recipient,email,request_hash,object_key,issuer,created_at,expires_at,token_hash,protection_version)
          VALUES (?,?,?,?,?,?,?,?,?,?,1)`)
          .bind(invite.id, serial, name, email, requestHash, objectKey, invite.issuer, now, now + lifetime, await hash(copyToken)),
        env.DB.prepare('UPDATE christmas_invites SET whatsapp=? WHERE id=? AND lease_until=?')
          .bind(whatsapp, invite.id, claim),
      ]);
    }
    const link = new URL('/presente/#' + copyToken, origin).href;
    const result = await brevo(env, 'smtp/email', {
      sender: { name: 'Mayla de Oliveira Lemos', email: sender },
      messageVersions: [{ to: [{ email }] }],
      subject: 'Feliz Natal! Seu presente é Biologia da IA',
      textContent: `Olá, ${name}!\n\n${message}\n\nBaixe seu exemplar individual em PDF: ${link}\n\nO link é pessoal e fica disponível por sete dias a partir da emissão.\n\nCom carinho,\nMayla de Oliveira Lemos`,
      headers: { idempotencyKey: invite.id },
    });
    if (!result.ok) {
      const receipt = await result.json<{ code?: string }>().catch(() => null);
      if (receipt?.code !== 'duplicate_parameter')
        throw new HttpError(502, 'Não foi possível enviar o e-mail. Tente novamente em instantes.');
    }
    await env.DB.prepare('UPDATE christmas_invites SET sent_at=? WHERE id=? AND lease_until=?')
      .bind(epoch(), invite.id, claim).run();
    return json({ ok: true });
  } finally {
    await env.DB.prepare('UPDATE christmas_invites SET lease_until=0 WHERE id=? AND lease_until=?')
      .bind(invite.id, claim).run();
  }
}
