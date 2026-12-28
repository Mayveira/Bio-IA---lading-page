interface Bindings {
  COMMERCE: Fetcher;
  ASSETS: Fetcher;
}

const policyRoutes = new Set([
  '/api/offer',
  '/api/orders',
  '/api/interest',
  '/api/admin/readiness',
  '/api/discover/report',
  '/api/discover/lead',
  '/api/discover/phone/verify',
  '/api/discover/complete',
  '/api/discover/download',
  '/api/discover/report-settings',
]);

export const onRequest: PagesFunction<Bindings> = async ({ request, env }) => {
  const headers = new Headers(request.headers);
  headers.delete('X-Bio-Policy-Terms');
  headers.delete('X-Bio-Policy-Privacy');
  const url = new URL(request.url);
  if (policyRoutes.has(url.pathname)) {
    try {
      const asset = await env.ASSETS.fetch(new URL('/politicas-publicadas.json', url));
      if (asset.ok) {
        const { terms, privacy } = await asset.json<{ terms?: unknown; privacy?: unknown }>();
        if (typeof terms === 'string' && /^[a-f0-9]{64}$/.test(terms))
          headers.set('X-Bio-Policy-Terms', terms);
        if (typeof privacy === 'string' && /^[a-f0-9]{64}$/.test(privacy))
          headers.set('X-Bio-Policy-Privacy', privacy);
      }
    } catch {
      // Workers treat any missing deployment evidence as a closed production offer.
    }
  }
  return env.COMMERCE.fetch(new Request(request, { headers }));
};
