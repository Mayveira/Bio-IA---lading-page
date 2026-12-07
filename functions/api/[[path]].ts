export const onRequest: PagesFunction<{ COMMERCE: Fetcher }> = ({ request, env }) =>
  env.COMMERCE.fetch(request);
