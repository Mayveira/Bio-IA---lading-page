export const onRequest: PagesFunction<{ COMMERCE: Fetcher }> = async ({ request, env, next }) => {
  const gate = new URL('/api/account/intelligence/gate', request.url);
  const headers = new Headers();
  const cookie = request.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const response = await env.COMMERCE.fetch(new Request(gate, { headers }));
  if (response.status === 401) return new Response(null, {
    status: 303, headers: { Location: '/conta/', 'Cache-Control': 'private, no-store' },
  });
  if (response.status !== 204) return new Response('Página indisponível.', {
    status: 404, headers: { 'Cache-Control': 'private, no-store' },
  });
  const page = await next();
  const protectedHeaders = new Headers(page.headers);
  protectedHeaders.set('Cache-Control', 'private, no-store');
  protectedHeaders.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(page.body, { status: page.status, headers: protectedHeaders });
};
