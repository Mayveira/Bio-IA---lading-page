function privateHeaders(input?: Headers) {
  const headers = new Headers(input);
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  return headers;
}

export const onRequest: PagesFunction<{ COMMERCE: Fetcher }> = async ({ request, env, next }) => {
  const gate = new URL('/api/account/intelligence/gate', request.url);
  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);

  let response: Response;
  try {
    response = await env.COMMERCE.fetch(new Request(gate, { headers }));
  } catch {
    return new Response('Página temporariamente indisponível.', { status: 503, headers: privateHeaders() });
  }
  if (response.status === 401) {
    const redirect = privateHeaders();
    redirect.set('Location', '/conta/');
    return new Response(null, { status: 303, headers: redirect });
  }
  if (response.status !== 204) return new Response('Página indisponível.', {
    status: 404, headers: privateHeaders(),
  });
  const page = await next();
  return new Response(page.body, { status: page.status, headers: privateHeaders(page.headers) });
};
