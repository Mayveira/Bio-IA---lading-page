export {};

interface Order {
  id: string;
  name: string;
  email: string;
  amount: number;
  method: 'pix' | 'card';
  checkout_id: string | null;
  payment_status: string;
  delivery_status: string;
  created_at: number;
  confirmed_at: number | null;
}

const messages: Record<string, string> = {
  pending: 'Pendente',
  paid: 'Pago',
  canceled: 'Cancelado',
  refunded: 'Estornado',
  disputed: 'Em disputa',
  waiting: 'Aguardando pagamento',
  queued: 'Na fila',
  sent: 'Aceito pelo provedor',
  failed: 'Falhou',
  revoked: 'Revogado',
};
const status = document.getElementById('admin-message')!;
const container = document.getElementById('admin-orders')!;
const token = document.querySelector<HTMLInputElement>('#admin-token');
const search = document.querySelector<HTMLInputElement>('#admin-order-id')!;
const navigation = document.getElementById('admin-pagination')!;
const next = document.querySelector<HTMLButtonElement>('#admin-next')!;
const prev = document.querySelector<HTMLButtonElement>('#admin-prev')!;
let page = 0;

async function query<T>(url: string, data?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (token?.value) headers.Authorization = 'Bearer ' + token.value;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    headers,
    ...(data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) }),
  });
  if (response.redirected || response.status === 401)
    throw new Error('Autentique-se para consultar pedidos.');
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Operação indisponível.');
  return result;
}

function element<K extends keyof HTMLElementTagNameMap>(name: K, text?: string) {
  const node = document.createElement(name);
  if (text) node.textContent = text;
  return node;
}

function action(order: Order, type: string, title: string, acknowledgment?: string) {
  const form = element('form');
  form.className = 'stack';
  const reference = element('input');
  if (type === 'confirm') {
    const label = element('label', 'Referência do crédito bancário');
    reference.required = true;
    reference.maxLength = 40;
    reference.minLength = 8;
    label.append(reference);
    form.append(label);
  }
  const verified = element('input');
  if (acknowledgment) {
    const check = element('label');
    check.className = 'check';
    verified.type = 'checkbox';
    verified.required = true;
    check.append(verified, element('span', acknowledgment));
    form.append(check);
  }
  const button = element('button', title);
  button.className = 'btn outline';
  const actions = element('div');
  actions.append(button);
  form.append(actions);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      await query('/api/admin/orders/' + order.id + '/' + type, {
        reference: reference.value,
        verified: verified.checked,
      });
      await load('Operação registrada.');
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Operação indisponível.';
    } finally {
      button.disabled = false;
    }
  });
  return form;
}

function render(order: Order) {
  const card = element('article');
  card.className = 'stack';
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    order.amount / 100,
  );
  const date = (value: number) => new Date(value * 1000).toLocaleString('pt-BR');
  card.append(
    element('h2', order.name),
    element('p', order.email),
    element('p', 'Pedido ' + order.id),
    element('p', `${order.method === 'pix' ? 'Pix' : 'Cartão'} · ${brl} · ${messages[order.payment_status]}`),
    element('p', `Entrega ${messages[order.delivery_status]} · Criado em ${date(order.created_at)}`),
  );
  if (order.checkout_id) card.append(element('p', 'Checkout Asaas ' + order.checkout_id));
  if (order.confirmed_at) card.append(element('p', 'Confirmado em ' + date(order.confirmed_at)));
  if (order.method === 'pix' && order.payment_status === 'pending') {
    card.append(
      action(order, 'confirm', 'Confirmar Pix', 'Conferi o crédito, o valor e o pedido no extrato bancário.'),
      action(order, 'cancel', 'Cancelar Pix pendente', 'Conferi que o crédito não consta no extrato.'),
    );
  }
  if (order.payment_status === 'paid') {
    if (order.method === 'pix')
      card.append(
        action(order, 'refund', 'Registrar reembolso Pix', 'Efetuei e conferi a devolução no banco.'),
      );
    if (['sent', 'failed'].includes(order.delivery_status))
      card.append(action(order, 'resend', 'Reenviar link e revogar o anterior'));
  }
  return card;
}

async function load(message?: string) {
  const id = search.value.trim();
  status.textContent = 'Consultando…';
  container.replaceChildren();
  navigation.hidden = true;
  try {
    const params = new URLSearchParams(id ? { id } : { page: String(page) });
    const results = await query<Order[]>('/api/admin/orders?' + params);
    container.replaceChildren(...results.map(render));
    status.textContent =
      message ?? (results.length ? `${results.length} pedido(s) nesta página.` : 'Nenhum pedido encontrado.');
    prev.disabled = page === 0;
    next.disabled = results.length < 25;
    navigation.hidden = !!id || (prev.disabled && next.disabled);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Consulta indisponível.';
  }
}

document.getElementById('admin-search')?.addEventListener('submit', (event) => {
  event.preventDefault();
  page = 0;
  void load();
});
document.getElementById('admin-all')?.addEventListener('click', () => {
  search.value = '';
  page = 0;
  void load();
});
prev.addEventListener('click', () => {
  page--;
  void load();
});
next.addEventListener('click', () => {
  page++;
  void load();
});

interface Readiness {
  sandbox: boolean;
  salesEnabled: boolean;
  database: boolean;
  book: boolean;
  overdueDeliveries: number | null;
  policies: { terms: boolean; privacy: boolean };
  pixEnabled: boolean;
  cardEnabled: boolean;
  pixConfigured: boolean;
  cardConfigured: boolean;
  interestConfigured: boolean;
}

const readinessButton = document.querySelector<HTMLButtonElement>('#admin-readiness')!;
const readinessMessage = document.querySelector<HTMLElement>('#readiness-message')!;
const readinessResult = document.querySelector<HTMLElement>('#readiness-result')!;
readinessButton.addEventListener('click', async () => {
  readinessButton.disabled = true;
  readinessResult.hidden = true;
  readinessMessage.textContent = 'Verificando configuração…';
  try {
    const current = await query<Readiness>('/api/admin/readiness');
    const rows = [
      ['Ambiente de pagamento', current.sandbox ? 'Teste' : 'Produção'],
      ['Chave geral de vendas', current.salesEnabled ? 'Ativada na configuração' : 'Desativada'],
      [
        'Banco de pedidos',
        current.database ? 'Tabelas verificadas' : 'Não foi possível verificar as tabelas',
      ],
      [
        'Entregas com falha ou na fila há 15 minutos',
        current.overdueDeliveries === null ? 'Não verificado' : String(current.overdueDeliveries),
      ],
      ['Arquivo privado do livro', current.book ? 'Encontrado' : 'Ausente, vazio ou indisponível'],
      [
        'Condições comerciais publicadas',
        current.policies.terms ? 'Versão conferida' : 'Sem versão aprovada correspondente',
      ],
      [
        'Política de privacidade publicada',
        current.policies.privacy ? 'Versão conferida' : 'Sem versão aprovada correspondente',
      ],
      [
        'Configuração de Pix',
        !current.pixEnabled ? 'Desativado' : current.pixConfigured ? 'Preenchida' : 'Incompleta',
      ],
      [
        'Configuração de cartão',
        !current.cardEnabled ? 'Desativado' : current.cardConfigured ? 'Preenchida' : 'Incompleta',
      ],
      ['Lista de interessados', current.interestConfigured ? 'Configurada' : 'Incompleta'],
    ];
    readinessResult.replaceChildren(
      ...rows.map(([label, value]) => {
        const row = element('div');
        row.append(element('dt', label), element('dd', value));
        return row;
      }),
    );
    readinessResult.hidden = false;
    readinessMessage.textContent =
      'Verificação concluída. Confirme as integrações com os testes de homologação.';
  } catch (error) {
    readinessMessage.textContent = error instanceof Error ? error.message : 'Verificação indisponível.';
  } finally {
    readinessButton.disabled = false;
  }
});
