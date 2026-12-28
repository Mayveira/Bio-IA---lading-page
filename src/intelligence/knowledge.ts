export {};

type SourceKind = 'autoral' | 'externa' | 'simulação';
type Document = {
  id: string; title: string; publisher: string; kind: SourceKind;
  dimensions: string[]; summary: string; href: string;
};
type Catalog = { canEdit: boolean; references: Document[]; dimensions: { id: string; title: string }[] };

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

const endpoint = '/api/account/intelligence/knowledge';
const get = (id: string) => document.getElementById('knowledge-' + id)!;

async function api<T>(query = '', data?: object): Promise<T> {
  const response = await fetch(endpoint + query, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {});
  if (response.status === 401) location.assign('/conta/');
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new Error(value?.error ?? 'Biblioteca indisponível.');
  return value;
}

function readingLink(href: string, title: string) {
  const link = element('a', 'Abrir referência');
  link.href = href;
  link.setAttribute('aria-label', 'Abrir referência: ' + title);
  if (href.startsWith('?document=')) {
    link.href = href + '#knowledge-reading';
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const url = new URL(location.href);
      url.searchParams.set('document', new URLSearchParams(href).get('document') ?? '');
      url.hash = 'knowledge-reading';
      history.replaceState(null, '', url);
      void readDocument(href);
    });
  }
  return link;
}

let readingSequence = 0;
async function readDocument(query: string) {
  const sequence = ++readingSequence;
  const section = get('reading');
  const title = get('reading-title');
  const content = get('reading-content');
  const status = get('reading-status');
  section.hidden = false;
  title.textContent = 'Leitura da referência';
  content.textContent = '';
  status.textContent = 'Carregando referência…';
  title.focus();
  try {
    const { document } = await api<{ document: { title: string; publisher: string; content: string; revision: number } }>(query);
    if (sequence !== readingSequence) return;
    title.textContent = document.title;
    status.textContent = `${document.publisher} · Revisão ${document.revision}`;
    content.textContent = document.content;
  } catch (error) {
    if (sequence === readingSequence)
      status.textContent = error instanceof Error ? error.message : 'Referência indisponível.';
  }
}

const ask = get('ask') as HTMLFormElement;
ask.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = ask.querySelector('button')!;
  if (submit.disabled) return;
  const output = get('answer');
  const status = get('answer-status');
  const question = new FormData(ask).get('question');
  submit.disabled = true;
  output.replaceChildren();
  status.textContent = 'Consultando as fontes disponíveis…';
  try {
    const answer = await api<{ mode: string; citations: (Pick<Document, 'title' | 'publisher' | 'kind' | 'href'> & { excerpt: string })[] }>(
      '', { action: 'ask', question },
    );
    status.textContent = answer.mode === 'insufficient'
      ? 'Não encontrei fontes suficientes para esta pergunta. Tente uma pergunta mais específica.'
      : 'Trechos relacionados, apresentados com a referência de origem.';
    for (const citation of answer.citations) {
      const card = document.createElement('article');
      card.append(element('h3', citation.title), element('p', citation.excerpt),
        element('small', sourceLabels[citation.kind] + ' · ' + citation.publisher + ' '), readingLink(citation.href, citation.title));
      output.append(card);
    }
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Consulta indisponível.';
  } finally { submit.disabled = false; }
});

type Editorial = {
  id: string; title: string; publisher: string; dimension: string; content: string;
  audience: string; status: string; revision: number;
};
let editorStarted = false;
function setupEditor(dimensions: Catalog['dimensions']) {
  if (editorStarted) return;
  editorStarted = true;
  const panel = get('editorial') as HTMLDetailsElement;
  const select = get('editor-select') as HTMLSelectElement;
  const editor = get('editor') as HTMLFormElement;
  const status = get('editor-status');
  const submit = editor.querySelector('button')!;
  const field = (name: string) => editor.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  let documents: Editorial[] = [];
  let current: Editorial | undefined;
  let draftId: string = crypto.randomUUID();
  let loaded = false;
  field('dimension').replaceChildren(...dimensions.map(item => new Option(item.title,item.id)));
  const edit = () => {
    current = documents.find(item => item.id === select.value);
    draftId = current?.id ?? crypto.randomUUID();
    editor.reset();
    get('editor-title').textContent = current ? `Editar referência · revisão ${current.revision}` : 'Nova referência';
    if (current) {
      for (const key of ['title','publisher','dimension','content','audience','status'] as const) field(key).value = current[key];
    }
    field('status').disabled = !current;
  };
  const reload = async (id = '') => {
    const data = await api<{ documents: Editorial[] }>('?editorial=1');
    documents = data.documents;
    const states: Record<string,string> = { draft:'Rascunho', published:'Publicado', archived:'Arquivado' };
    select.replaceChildren(new Option('Nova referência',''),
      ...documents.map(item => new Option(item.title + ' · ' + states[item.status], item.id)));
    select.value = id;
    edit();
    loaded = true;
  };
  select.addEventListener('change', () => { edit(); status.textContent = ''; });
  panel.addEventListener('toggle', async () => {
    if (!panel.open || loaded) return;
    submit.disabled = true;
    try { await reload(); status.textContent = ''; }
    catch (error) { status.textContent = error instanceof Error ? error.message : 'Catálogo indisponível.'; }
    finally { submit.disabled = !loaded; }
  });
  editor.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || !loaded) return;
    const data = Object.fromEntries(new FormData(editor));
    submit.disabled = select.disabled = true;
    try {
      const { document } = await api<{ document: Editorial }>('', {
        ...data, action:'save', id:draftId, revision:current?.revision ?? 0, status: data.status ?? 'draft',
      });
      status.textContent = 'Referência salva.';
      await reload(document.id);
      const params = new URLSearchParams(location.search);
      params.delete('document');
      void search(params);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Não foi possível salvar a referência.';
    } finally { submit.disabled = select.disabled = false; }
  });
  panel.hidden = false;
}

async function search(params: URLSearchParams) {
  button.disabled = true;
  feedback.textContent = 'Buscando referências…';
  try {
    const { references, dimensions, canEdit } = await api<Catalog>('?' + params);
    ask.hidden = false;
    if (canEdit) setupEditor(dimensions);
    if (dimensionSelect.options.length === 1)
      for (const { id, title } of dimensions) dimensionSelect.add(new Option(title, id));
    dimensionSelect.value = params.get('dimension') ?? '';
    const topics = new Map(dimensions.map(({ id, title }) => [id, title]));
    results.replaceChildren(...references.map(reference => {
      const card = document.createElement('article');
      const link = readingLink(reference.href, reference.title);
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
const initialDocument = initial.get('document');
initial.delete('document');
void search(initial);
if (initialDocument !== null) void readDocument('?' + new URLSearchParams({ document: initialDocument }));
