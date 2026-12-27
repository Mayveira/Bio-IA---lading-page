import { createServer } from 'node:http';
import { randomBytes, pbkdf2Sync } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, extname, join, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';

const bundle = process.env.BIO_INTELLIGENCE_BUNDLE;
const password = process.env.BIO_PREVIEW_PASSWORD;
if (!bundle || !password || password.length < 12 || password.length > 128)
  throw new Error('Defina BIO_PREVIEW_PASSWORD com 12 a 128 caracteres e execute scripts/preview-intelligence.sh.');
const { accountRoute } = await import(pathToFileURL(join(bundle, 'worker.mjs')).href);
const { onRequest: protect } = await import(pathToFileURL(join(bundle, 'middleware.mjs')).href);
const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for (const name of (await readdir('worker/migrations')).filter(name => /^\d+.*\.sql$/.test(name)).sort())
  sqlite.exec(await readFile(join('worker/migrations', name), 'utf8'));
const salt = randomBytes(16).toString('hex');
const email = 'aurora@example.test';
const hash = pbkdf2Sync(password, salt, 100_000, 32, 'sha256').toString('hex');
const now = Math.floor(Date.now() / 1000);
sqlite.prepare(`INSERT INTO member_accounts(id,name,email,salt,password_hash,created_at,verified_at)
  VALUES ('preview-aurora','Grupo Aurora',?,?,?,?,?)`).run(email, salt, hash, now, now);
const port = Number(process.env.BIO_PREVIEW_PORT || 3088);
const origin = 'http://localhost:' + port;
const root = resolve('dist');
function prepare(sql, args = []) {
  const statement = () => sqlite.prepare(sql);
  return {
    bind: (...values) => prepare(sql, values),
    first: async column => {
      const row = statement().get(...args);
      return column ? row?.[column] ?? null : row ?? null;
    },
    all: async () => ({ results: statement().all(...args) }),
    run: async () => ({ meta: statement().run(...args) }),
    write: /^\s*(UPDATE|DELETE|INSERT)\b/i.test(sql),
  };
}
const env = {
  MODE: 'local', INTELLIGENCE_PREVIEW: 'true', SITE_ORIGIN: origin,
  RATE_SECRET: randomBytes(32).toString('hex'),
  DB: { prepare, async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const result = [];
      for (const statement of statements) result.push(await (statement.write ? statement.run() : statement.all()));
      sqlite.exec('COMMIT');
      return result;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  } },
};
async function account(request) {
  try { return await accountRoute(request, env, new URL(request.url)); }
  catch (error) {
    return Response.json({ error: error.status ? error.message : 'Serviço indisponível.' }, {
      status: error.status ?? 500, headers: { 'Cache-Control': 'no-store' },
    });
  }
}
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
async function asset(pathname) {
  const path = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
  if (!path.startsWith(root + sep)) return new Response(null, { status: 404 });
  try { return new Response(await readFile(path), { headers: { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream' } }); }
  catch { return new Response('Página indisponível.', { status: 404 }); }
}
const redirects = new Set(['/conta', '/conta/discovery-intelligence', '/conta/discovery-intelligence/knowledge', '/conta/discovery-intelligence/academy', '/conta/discovery-intelligence/lab', '/conta/discovery-intelligence/consulting', '/conta/discovery-intelligence/mentoring', '/conta/discovery-intelligence/meu-bioia', '/conta/discovery-intelligence/privacidade']);
const routes = new Set([
  '/api/account/session', '/api/account/login', '/api/account/logout',
  '/api/account/intelligence/scenario', '/api/account/intelligence/explain', '/api/account/intelligence/progress', '/api/account/intelligence/cycles', '/api/account/intelligence/cycles/export', '/api/account/intelligence/knowledge', '/api/account/intelligence/academy', '/api/account/intelligence/academy/video', '/api/account/intelligence/lab', '/api/account/intelligence/consulting', '/api/account/intelligence/mentoring', '/api/account/intelligence/hub', '/api/account/intelligence/privacy', '/api/account/intelligence/privacy/export',
]);
createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, origin);
    if (url.origin !== origin) { outgoing.writeHead(400).end(); return; }
    const post = incoming.method === 'POST';
    const chunks = [];
    let size = 0;
    if (post) for await (const chunk of incoming) {
      size += chunk.length;
      if (size > 65536) { outgoing.writeHead(413).end(); return; }
      chunks.push(chunk);
    }
    const request = new Request(url, { method: incoming.method, headers: incoming.headers, body: post ? Buffer.concat(chunks) : undefined });
    const pathname = url.pathname;
    let response;
    if (routes.has(pathname)) response = await account(request);
    else if (redirects.has(pathname)) response = Response.redirect(origin + pathname + '/');
    else if (pathname.startsWith('/conta/discovery-intelligence/')) response = await protect({
      request, env: { COMMERCE: { fetch: account } },
      next: () => asset(pathname),
    });
    else if (pathname === '/' || pathname === '/conta/' || pathname.startsWith('/_astro/') || pathname === '/oficial/bio-origin.svg')
      response = pathname === '/' ? Response.redirect(origin + '/conta/') : await asset(pathname);
    else response = new Response('A prévia local cobre somente a conta e o Discovery Intelligence.', { status: 404 });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch { outgoing.writeHead(500).end('Prévia local indisponível.'); }
}).listen(port, '127.0.0.1', () => {
  console.log(`Prévia local: ${origin}/conta/ · conta fictícia ${email}`);
});
