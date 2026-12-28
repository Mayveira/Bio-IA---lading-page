export {};
const path = location.pathname.replace(/\/?$/, '/');
const routes: Record<string, string> = {
  '/diagnostico/': 'diagnostico', '/discover/': 'diagnostico', '/livro/': 'livro',
  '/toolkit/': 'toolkit', '/autora/': 'autora', '/faq/': 'faq',
};
if (['/', '/privacidade/', ...Object.keys(routes)].includes(path)) {
  const record = (event: string) => {
    void fetch('/api/site-usage', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'omit', keepalive: true, body: JSON.stringify({ path, event }),
    }).catch(() => {});
  };
  record('view');
  document.addEventListener('click', event => {
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== location.origin) return;
    const feature = routes[anchor.pathname.replace(/\/?$/, '/')];
    if (feature) record(feature);
  });
}
