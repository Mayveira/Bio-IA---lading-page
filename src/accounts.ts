export {};
type Account = { name: string; email: string; role: 'member' | 'admin' };
type Usage = { day: string; path: string; event: string; total: number };
type Discovery = { track: string; reports: number; people: number };
type Report = { name: string; email: string; track: string; scores: string; created_at: number };
const get = (id: string) => document.getElementById(id)!;
const status = get('account-status');
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
const number = new Intl.NumberFormat('pt-BR');
const tracks: Record<string, string> = { individual: 'Individual', organization: 'Organizacional' };
let page = 0;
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
    const dimensions = parsed?.results;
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

async function dashboard() {
  const form = get('account-metrics') as HTMLFormElement;
  const days = String(new FormData(form).get('days'));
  const { usage, discovery } = await request<{ usage: Usage[]; discovery: Discovery[] }>('overview?days=' + days);
  const totals = usage.reduce((totals, row) => {
    totals[row.event === 'view' ? 0 : 1] += row.total;
    return totals;
  }, [0, 0]);
  const summary = document.createElement('p');
  summary.textContent = `${number.format(totals[0])} visualizações · ${number.format(totals[1])} cliques · ${number.format(discovery.reduce((sum, row) => sum + row.reports, 0))} relatórios salvos`;
  get('account-dashboard').replaceChildren(
    summary,
    table('Discovery por modalidade', ['Modalidade', 'Relatórios', 'Pessoas únicas'], discovery.map(row => [tracks[row.track] ?? row.track, row.reports, row.people])),
    table('Atividade diária por página', ['Data', 'Página', 'Evento', 'Total'], usage.map(row => [
      row.day.split('-').reverse().join('/'), row.path, row.event === 'view' ? 'Visualização' : 'Clique em ' + row.event, row.total,
    ])),
  );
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
      const { reports, more } = await request<{ reports: Report[]; more: boolean }>('reports?page=' + target);
      page = target;
      get('account-previous').hidden = page === 0;
      get('account-next').hidden = !more;
      get('account-results').replaceChildren(table('Resultados salvos', ['Nome', 'E-mail', 'Diagnóstico', 'Data', 'Pontuação'],
        reports.map(row => [row.name, row.email, tracks[row.track] ?? row.track, date.format(row.created_at * 1000), score(row.scores)])));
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
