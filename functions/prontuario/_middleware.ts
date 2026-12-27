interface Bindings { COMMERCE: Fetcher }

export const onRequest: PagesFunction<Bindings> = async ({ request, env, next }) => {
  const url = new URL(request.url);
  const session = new Request(new URL('/api/toolkit/session', url), {
    headers: { Cookie: request.headers.get('Cookie') ?? '' },
  });
  const authorized = await env.COMMERCE.fetch(session).catch(() => null);
  if (!authorized?.ok) {
    return new Response(null, { status: 303, headers: {
      Location: '/toolkit/acesso', 'Cache-Control': 'private, no-store',
    } });
  }
  const asset = await next();
  const response = new Response(asset.body, asset);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};
