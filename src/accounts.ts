export {};
type Account = { name: string; email: string; role: 'member' | 'admin' };
type Usage = { day: string; path: string; event: string; total: number };
type ReportCounts = { reports: number; screenComplete: number; screenPending: number };
type Discovery = ReportCounts & { track: string; people: number; scored: number; scoreAverage: number | null };
type DiscoveryDay = ReportCounts & { day: string };
type Report = { name: string; email: string; track: string; scores: string; created_at: number; status: string };
const get = (id: string) => document.getElementById(id)!;
const status = get('account-status');
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
const number = new Intl.NumberFormat('pt-BR');
const tracks: Record<string, string> = { individual: 'Individual', organization: 'Organizacional' };
let page = 0;
let reportDays = '30';
const reportStatus: Record<string,string> = {
  screen_complete:'Concluído em tela', screen_pending:'Pendente em tela', queued:'Na fila de envio',
  sent:'Enviado por e-mail', failed:'Falha no envio', sending:'Em processamento',
};
const fragment = new URLSearchParams(location.hash.slice(1));
const emailToken = fragment.get('token') ?? '';
const emailAction = fragment.get('action');
const verifying = emailAction === 'verify-email';
const hasEmailAction = (verifying || emailAction === 'reset-password') && /^[a-f0-9]{64}$/.test(emailToken);

async function request<T>(path: string, payload?: object): Promise<T> {
  const response = await fetch('/api/account/' + path, payload === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? 'Serviço indisponível. Tente novamente.');
  return data;
}

function table(caption: string, columns: string[], rows: (string | number)[][]) {
  const wrapper = document.createElement('div');
  wrapper.className = 'table-scroll';
  const table = document.createElement('table');
  table.createCaption().textContent = caption;
  const header = table.createTHead().insertRow();
  for (const column of columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = column;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = String(value);
  }
  wrapper.append(table);
  return wrapper;
}

function score(value: string) {
  try {
    const parsed = JSON.parse(value);
    const total = parsed?.total ?? parsed?.overall;
    const dimensions = parsed?.scores ?? parsed?.results;
    const parts = typeof total === 'number' ? [`Geral ${total}/100`] : ['Sem nota geral'];
    if (Array.isArray(dimensions)) for (const item of dimensions) {
      if (typeof item?.title === 'string') parts.push(`${item.title} ${typeof item.score === 'number' ? item.score + '/100' : 'sem nota'}`);
    }
    return parts.join(' · ');
  } catch {
    return 'Resultado indisponível';
  }
}

async function refresh() {
  const { account, intelligencePreview } = await request<{ account: Account | null; intelligencePreview: boolean }>('session');
  get('account-intelligence').hidden = !account || !intelligencePreview;
  get('account-hub').hidden = !account || !intelligencePreview;
  get('account-forms').hidden = Boolean(account);
  get('account-help').hidden = Boolean(account);
  get('account-profile').hidden = !account;
  get('account-admin').hidden = account?.role !== 'admin';
  if (account) {
    get('account-name').textContent = account.name;
    get('account-role').textContent = account.role === 'admin' ? 'Administrador' : 'Membro';
  } else {
    for (const id of ['account-dashboard', 'account-results', 'account-orders', 'account-name', 'account-role']) get(id).textContent = '';
    page = 0;
  }
  if (account?.role === 'admin') await dashboard();
}

function dashboardBlock(title: string, className = '') {
  const block = document.createElement('section');
  block.className = 'monitor-block ' + className;
  const heading = document.createElement('h3');
  heading.textContent = title;
  block.append(heading);
  return block;
}

function collapsible(title: string, content: HTMLElement) {
  const panel = document.createElement('details');
  const toggle = document.createElement('summary');
  toggle.textContent = title;
  panel.append(toggle,content);
  return panel;
}

function discoveryTrend(rows: DiscoveryDay[], days: number) {
  const block = dashboardBlock('Evolução do Discovery', 'monitor-trend');
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Nenhum registro do Discovery no período.';
    block.append(empty);
    return block;
  }
  const binSize = days <= 30 ? 1 : days <= 90 ? 7 : days <= 180 ? 14 : 30;
  const day = 86_400_000;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year:'numeric',month:'2-digit',day:'2-digit' })
    .formatToParts(new Date());
  const component = (name: string) => Number(parts.find(part => part.type === name)?.value);
  const first = Date.UTC(component('year'),component('month')-1,component('day')) - (days-1)*day;
  const bins = Array.from({length:Math.ceil(days/binSize)},(_,index)=>({
    time:first + index*binSize*day, reports:0, screenComplete:0, screenPending:0,
  }));
  for (const row of rows) {
    const index = Math.floor((Date.parse(row.day + 'T00:00:00Z') - first)/(binSize*day));
    const bin = bins[index];
    if (bin) {
      bin.reports += row.reports;
      bin.screenComplete += row.screenComplete;
      bin.screenPending += row.screenPending;
    }
  }
  const axisDate = new Intl.DateTimeFormat('pt-BR',{ day:'2-digit',month:'2-digit',timeZone:'UTC' });
  const peak = Math.max(1,...bins.map(bin=>bin.reports));
  const plot = document.createElement('div');
  plot.className = 'monitor-plot';
  plot.setAttribute('aria-hidden','true');
  const labels = document.createElement('div');
  labels.className = 'monitor-plot-labels';
  labels.setAttribute('aria-hidden','true');
  for (const bin of bins) {
    const bar = document.createElement('div');
    bar.className = 'monitor-bar';
    bar.style.height = (100 * bin.reports / peak) + '%';
    bar.title = `${axisDate.format(bin.time)} · ${number.format(bin.reports)} registros`;
    for (const [name,count] of [
      ['complete',bin.screenComplete],['pending',bin.screenPending],['other',Math.max(0,bin.reports-bin.screenComplete-bin.screenPending)],
    ] as const) {
      if (!count) continue;
      const segment = document.createElement('span');
      segment.className = 'monitor-' + name;
      segment.style.flexGrow = String(count);
      bar.append(segment);
    }
    plot.append(bar);
  }
  for (const bin of [bins[0],bins[Math.floor((bins.length-1)/2)],bins[bins.length-1]]) {
    const label = document.createElement('span');
    label.textContent = axisDate.format(bin.time);
    labels.append(label);
  }
  const description = document.createElement('p');
  description.textContent = binSize === 1 ? 'Registros por dia · maior volume: ' + number.format(peak)
    : `Registros em blocos de até ${binSize} dias · maior volume: ${number.format(peak)}`;
  const legend = document.createElement('ul');
  legend.className = 'monitor-legend';
  for (const [key,label] of [['complete','Concluídos em tela'],['pending','Pendentes em tela'],['other','Outros status']]) {
    const item = document.createElement('li');
    item.className = 'monitor-key-' + key;
    item.textContent = label;
    legend.append(item);
  }
  block.append(description,plot,labels,legend,collapsible('Ver valores por dia',
    table('Discovery por dia',['Data','Registros','Concluídos em tela','Pendentes em tela'],rows.map(row=>[
      row.day.split('-').reverse().join('/'),row.reports,row.screenComplete,row.screenPending,
    ]))));
  return block;
}

function discoveryModalities(rows: Discovery[]) {
  const block = dashboardBlock('Por modalidade');
  if (!rows.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Nenhuma modalidade com registros no período.';
    block.append(empty);
    return block;
  }
  const total = rows.reduce((count,row)=>count+row.reports,0);
  for (const row of rows) {
    const item = document.createElement('article');
    item.className = 'monitor-modality';
    const heading = document.createElement('h4');
    heading.textContent = tracks[row.track] ?? row.track;
    const amount = document.createElement('strong');
    amount.textContent = number.format(row.reports) + (row.reports === 1 ? ' registro' : ' registros');
    const ratio = document.createElement('progress');
    ratio.max = total || 1;
    ratio.value = row.reports;
    ratio.setAttribute('aria-label', 'Proporção de registros: ' + heading.textContent);
    const scores = document.createElement('small');
    scores.textContent = row.scoreAverage === null ? 'Sem nota disponível'
      : `Média ${number.format(row.scoreAverage)}/100 · ${number.format(row.scored)} com nota`;
    const people = document.createElement('small');
    people.textContent = number.format(row.people) + (row.people === 1 ? ' e-mail distinto' : ' e-mails distintos');
    item.append(heading, amount, ratio, scores, people);
    block.append(item);
  }
  return block;
}

async function dashboard() {
  const form = get('account-metrics') as HTMLFormElement;
  const days = String(new FormData(form).get('days'));
  const { usage, discovery, discoveryDaily } = await request<{ usage: Usage[]; discovery: Discovery[]; discoveryDaily: DiscoveryDay[] }>('overview?days=' + days);
  reportDays = days;
  page = 0;
  for (const id of ['account-previous','account-next']) get(id).hidden = true;
  get('account-results').replaceChildren();
  const totals = usage.reduce((totals, row) => {
    totals[row.event === 'view' ? 0 : 1] += row.total;
    return totals;
  }, [0, 0]);
  const sum = (key: keyof ReportCounts | 'scored') => discovery.reduce((count,row) => count + row[key],0);
  const cards = document.createElement('div');
  cards.className = 'discovery-cards';
  for (const [label,value] of [
    ['Registros do Discovery',sum('reports')],
    ['Concluídos em tela',sum('screenComplete')],
    ['Pendentes em tela',sum('screenPending')],
    ['Registros com nota',sum('scored')],
  ] as const) {
    const card = document.createElement('div');
    const amount = document.createElement('strong');
    amount.textContent = number.format(value);
    const caption = document.createElement('span');
    caption.textContent = label;
    card.append(amount,caption);
    cards.append(card);
  }
  const summary = document.createElement('p');
  summary.textContent = `Últimos ${days} dias. Os indicadores incluem registros de teste se estiverem no banco consultado. Os estados em tela são contados separadamente da entrega por e-mail.`;
  const visits = document.createElement('p');
  visits.textContent = `Site: ${number.format(totals[0])} visualizações · ${number.format(totals[1])} cliques.`;
  const charts = document.createElement('div');
  charts.className = 'monitor-charts';
  charts.append(discoveryTrend(discoveryDaily,Number(days)),discoveryModalities(discovery));
  const traffic = dashboardBlock('Atividade do site');
  traffic.append(visits, collapsible('Ver atividade por página',
    table('Atividade diária por página', ['Data','Página','Evento','Total'], usage.map(row=>[
      row.day.split('-').reverse().join('/'),row.path,row.event === 'view' ? 'Visualização' : 'Clique em ' + row.event,row.total,
    ]))));
  get('account-dashboard').replaceChildren(cards, charts, summary, traffic);
}

async function action(button: HTMLButtonElement, run: () => Promise<void>) {
  button.disabled = true;
  status.textContent = '';
  try { await run(); } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Tente novamente.';
  } finally { button.disabled = false; }
}

for (const form of document.querySelectorAll<HTMLFormElement>('#account-forms form')) {
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    void action(form.querySelector('button')!, async () => {
      const route = form.dataset.action!;
      await request(route, {
        name: data.get('name'), email: data.get('email'), password: data.get('password'), privacy: data.has('privacy'),
      });
      form.reset();
      if (route === 'register') status.textContent = 'Conta criada. Confira seu e-mail para confirmar o cadastro.';
      else await refresh();
    });
  });
}

get('account-metrics').addEventListener('submit', event => {
  event.preventDefault();
  void action((event.currentTarget as HTMLFormElement).querySelector('button')!, dashboard);
});
const orderNames: Record<string, string> = {
  'biologia-da-ia-digital': 'Biologia da IA', 'bio-ia-toolkit': 'BIO-IA™ Toolkit',
  'biologia-da-ia-com-toolkit': 'Livro + Toolkit',
};
const orderStatus: Record<string, string> = {
  pending: 'Pendente', paid: 'Pago', canceled: 'Cancelado', refunded: 'Reembolsado',
  disputed: 'Em disputa', waiting: 'Aguardando pagamento', queued: 'Na fila',
  sent: 'Enviado', failed: 'Falha no envio', revoked: 'Acesso revogado',
};
get('account-orders-load').addEventListener('click', event => {
  void action(event.currentTarget as HTMLButtonElement, async () => {
    type Order = { id: string; product: string; payment_status: string; delivery_status: string; created_at: number };
    const { orders } = await request<{ orders: Order[] }>('orders');
    get('account-orders').replaceChildren();
    if (!orders.length) {
      get('account-orders').textContent = 'Nenhum pedido encontrado para o e-mail confirmado nesta conta.';
      return;
    }
    get('account-orders').append(table('Pedidos deste e-mail', ['Data', 'Produto', 'Pagamento', 'Entrega'], orders.map(row => [
      date.format(row.created_at * 1000), orderNames[row.product] ?? row.product,
      orderStatus[row.payment_status] ?? row.payment_status, orderStatus[row.delivery_status] ?? row.delivery_status,
    ])));
  });
});

get('account-logout').addEventListener('click', event => {
  void action(event.currentTarget as HTMLButtonElement, async () => { await request('logout', {}); await refresh(); });
});
for (const [id, delta] of [['account-reports', 0], ['account-previous', -1], ['account-next', 1]] as const) {
  get(id).addEventListener('click', event => {
    void action(event.currentTarget as HTMLButtonElement, async () => {
      const target = delta ? page + delta : 0;
      const { reports, more } = await request<{ reports: Report[]; more: boolean }>('reports?' + new URLSearchParams({page:String(target),days:reportDays}));
      page = target;
      get('account-previous').hidden = page === 0;
      get('account-next').hidden = !more;
      get('account-results').replaceChildren(table('Resultados salvos · últimos ' + reportDays + ' dias', ['Nome', 'E-mail', 'Diagnóstico', 'Data', 'Pontuação', 'Status'],
        reports.map(row => [row.name, row.email, tracks[row.track] ?? row.track, date.format(row.created_at * 1000), score(row.scores), Object.hasOwn(reportStatus,row.status) ? reportStatus[row.status] : row.status])));
    });
  });
}
for (const form of document.querySelectorAll<HTMLFormElement>('form[data-email-action]')) {
  form.addEventListener('submit', event => {
    event.preventDefault();
    void action(form.querySelector('button')!, async () => {
      const data = new FormData(form);
      const route = form.dataset.emailAction!;
      await request(route, { email: data.get('email'), password: data.get('password') });
      form.reset();
      status.textContent = route === 'request-reset'
        ? 'Se houver uma conta confirmada nesse e-mail, você receberá o link.'
        : 'Se os dados estiverem corretos, você receberá um novo link de confirmação.';
      status.scrollIntoView({ block: 'nearest' });
    });
  });
}

if (hasEmailAction) {
  const form = get('account-email-complete') as HTMLFormElement;
  form.hidden = false;
  get('account-email-title').textContent = verifying ? 'Confirmar e-mail' : 'Criar nova senha';
  get('account-email-password-label').textContent = verifying ? 'Senha escolhida no cadastro' : 'Nova senha (mínimo de 12 caracteres)';
  form.querySelector('input')!.autocomplete = verifying ? 'current-password' : 'new-password';
  form.addEventListener('submit', event => {
    event.preventDefault();
    void action(form.querySelector('button')!, async () => {
      await request(emailAction!, { token: emailToken, password: new FormData(form).get('password') });
      history.replaceState(null, '', location.pathname + location.search);
      form.reset();
      form.hidden = true;
      await refresh();
      status.textContent = verifying ? 'E-mail confirmado. Você já pode entrar.' : 'Senha atualizada. Entre com a nova senha.';
    });
  });
} else {
  void refresh().catch(() => { status.textContent = 'O acesso à conta está temporariamente indisponível.'; });
}
