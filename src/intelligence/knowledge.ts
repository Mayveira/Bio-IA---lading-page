export {};

type SourceKind = 'autoral' | 'externa' | 'simulação';
type Document = {
  id: string; title: string; publisher: string; kind: SourceKind;
  dimensions: string[]; summary: string; href: string;
};
type Catalog = { references: Document[]; dimensions: { id: string; title: string }[] };

const form = document.querySelector<HTMLFormElement>('#knowledge-search')!;
const results = document.getElementById('knowledge-results')!;
const feedback = document.getElementById('knowledge-status')!;
const button = form.querySelector<HTMLButtonElement>('button')!;
const dimensionSelect = form.querySelector<HTMLSelectElement>('[name=dimension]')!;
const sourceLabels: Record<SourceKind, string> = {
  autoral: 'Autoral BIO-IA™', externa: 'Referência externa', simulação: 'Simulação',
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function search(params: URLSearchParams) {
  button.disabled = true;
  feedback.textContent = 'Buscando referências…';
  try {
    const response = await fetch('/api/account/intelligence/knowledge?' + params);
    if (response.status === 401) { location.assign('/conta/'); return; }
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new Error(data?.error ?? 'Biblioteca indisponível.');
    const { references, dimensions } = data as Catalog;
    if (dimensionSelect.options.length === 1)
      for (const { id, title } of dimensions) dimensionSelect.add(new Option(title, id));
    dimensionSelect.value = params.get('dimension') ?? '';
    const topics = new Map(dimensions.map(({ id, title }) => [id, title]));
    results.replaceChildren(...references.map(reference => {
      const card = document.createElement('article');
      const link = element('a', 'Abrir referência');
      link.href = reference.href;
      link.setAttribute('aria-label', 'Abrir referência: ' + reference.title);
      card.append(
        element('small', sourceLabels[reference.kind] + ' · ' + reference.publisher),
        element('h2', reference.title), element('p', reference.summary),
        element('small', reference.dimensions.map(id => topics.get(id)).join(' · ')), link,
      );
      return card;
    }));
    form.hidden = false;
    feedback.textContent = references.length === 1 ? '1 referência encontrada.'
      : references.length > 1 ? references.length + ' referências encontradas.' : 'Nenhuma referência encontrada. Ajuste os filtros.';
  } catch (error) {
    results.replaceChildren();
    form.hidden = false;
    feedback.textContent = error instanceof Error ? error.message : 'Biblioteca indisponível.';
  } finally { button.disabled = false; }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(form)) if (typeof value === 'string' && value.trim()) params.set(key, value.trim());
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  void search(params);
});
const initial = new URLSearchParams(location.search);
for (const name of ['q', 'kind']) {
  const field = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
  field.value = initial.get(name) ?? '';
}
void search(initial);
