const policies = import.meta.glob<string>('./policies/*.html', {
  eager: true,
  query: '?raw',
  import: 'default',
});

export function getEntry(page: 'condicoes' | 'privacidade') {
  return policies[`./policies/${page}.html`];
}
