type MentoringRequest = {
  id: string; competencyId: string; objective: string;
  status: 'pending' | 'scheduled' | 'declined' | 'cancelled';
  requestedAt: number; scheduledAt: number | null; reply: string;
};
export type MentoringData = {
  competencies: { id: string; title: string }[];
  requests: MentoringRequest[];
  canManageRequests: boolean;
};
type Api = <T>(data?: object, query?: string) => Promise<T>;
const formattedDate = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});
type AgendaEntry = { competencyId: string; scheduledAt: number };
type Queue = { queue: MentoringRequest[]; agenda: AgendaEntry[] };
const labels = { pending: 'Em análise', scheduled: 'Agendada', declined: 'Não aprovada', cancelled: 'Cancelada' };

export function setupMentoringRequests(get: (id: string) => HTMLElement, api: Api, catalog: MentoringData) {
  const form = get('request-form') as HTMLFormElement;
  const status = get('request-status');
  const select = form.elements.namedItem('competencyId') as HTMLSelectElement;
  const submit = form.querySelector('button')!;
  const list = get('request-list');
  const titleFor = (id: string) => catalog.competencies.find(item => item.id === id)?.title ?? id;
  select.replaceChildren(...catalog.competencies.map(item => new Option(item.title, item.id)));
  let id = crypto.randomUUID();
  const render = (requests: MentoringRequest[]) => {
    submit.disabled = requests.some(item => item.status === 'pending');
    const entries = requests.map(item => {
      const card = document.createElement('li');
      const heading = document.createElement('strong');
      heading.textContent = titleFor(item.competencyId) + ' · ' + labels[item.status];
      const objective = document.createElement('p');
      objective.textContent = item.objective;
      card.append(heading, objective);
      if (item.status === 'scheduled' && item.scheduledAt !== null) {
        const time = document.createElement('p');
        time.textContent = formattedDate.format(item.scheduledAt * 1000) + ' · horário de Brasília · 30 minutos';
        const download = document.createElement('a');
        download.href = '/api/account/intelligence/mentoring?' + new URLSearchParams({ calendar: item.id });
        download.className = 'btn outline';
        download.textContent = 'Baixar evento de calendário';
        const hint = document.createElement('p');
        hint.textContent = 'A importação é manual. Se cancelar aqui, remova também o evento no seu calendário.';
        card.append(time, download, hint);
      }
      if (item.reply) {
        const reply = document.createElement('p');
        reply.textContent = 'Resposta · ' + item.reply;
        card.append(reply);
      }
      if (item.status === 'pending' || (item.status === 'scheduled' && item.scheduledAt !== null && item.scheduledAt * 1000 > Date.now())) {
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'btn outline';
        cancel.textContent = 'Cancelar solicitação';
        cancel.addEventListener('click', async () => {
          cancel.disabled = true;
          try {
            const result = await api<{requests: MentoringRequest[]}>({ action: 'cancelMentor', id: item.id });
            render(result.requests);
            status.textContent = 'Solicitação cancelada.';
          } catch (error) {
            status.textContent = error instanceof Error ? error.message : 'Não foi possível cancelar.';
            cancel.disabled = false;
          }
        });
        card.append(cancel);
      }
      return card;
    });
    list.replaceChildren(...entries);
    get('requests-empty').hidden = entries.length > 0;
    get('requests-pending').hidden = !submit.disabled;
  };
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    submit.disabled = true;
    try {
      const result = await api<{ requests: MentoringRequest[] }>({ ...data, action: 'requestMentor', id });
      form.reset();
      id = crypto.randomUUID();
      render(result.requests);
      status.textContent = 'Solicitação registrada. Acompanhe a resposta nesta página.';
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Não foi possível registrar a solicitação.';
      submit.disabled = false;
    }
  });
  render(catalog.requests);
  get('requests').hidden = false;
  if (catalog.canManageRequests) {
    get('request-admin').hidden = false;
    void loadQueue(get, api, titleFor);
  }
}

async function loadQueue(get: (id: string) => HTMLElement, api: Api, titleFor: (id: string) => string) {
  const status = get('queue-status');
  const list = get('queue-list');
  const refresh = get('queue-refresh') as HTMLButtonElement;
  const agendaList = get('agenda-list');
  const render = ({ queue, agenda }: Queue) => {
    agendaList.replaceChildren(...agenda.map(entry => {
      const row = document.createElement('li');
      row.textContent = formattedDate.format(entry.scheduledAt * 1000) + ' · ' + titleFor(entry.competencyId);
      return row;
    }));
    get('agenda-empty').hidden = agenda.length > 0;
    list.replaceChildren(...queue.map(item => {
      const form = document.createElement('form');
      form.className = 'stack';
      const title = document.createElement('strong');
      title.textContent = titleFor(item.competencyId);
      const objective = document.createElement('p');
      objective.textContent = item.objective;
      const decision = document.createElement('select');
      decision.append(new Option('Agendar', 'scheduled'), new Option('Não aprovar', 'declined'));
      const decisionLabel = document.createElement('label');
      decisionLabel.append('Decisão', decision);
      const time = document.createElement('input');
      time.type = 'datetime-local';
      time.required = true;
      time.step = '1800';
      const timeLabel = document.createElement('label');
      timeLabel.append('Início da sessão (UTC)', time);
      decision.addEventListener('change', () => {
        timeLabel.hidden = decision.value !== 'scheduled';
        time.required = decision.value === 'scheduled';
      });
      const message = document.createElement('textarea');
      message.required = true;
      message.minLength = 5;
      message.maxLength = 500;
      const messageLabel = document.createElement('label');
      messageLabel.append('Resposta à solicitação', message);
      const save = document.createElement('button');
      save.className = 'btn';
      save.textContent = 'Registrar resposta';
      const feedback = document.createElement('p');
      feedback.setAttribute('role', 'status');
      form.append(title, objective, decisionLabel, timeLabel, messageLabel, save, feedback);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        if (save.disabled) return;
        save.disabled = true;
        refresh.disabled = true;
        try {
          const result = await api<Queue>({
            action: 'respondMentor', id: item.id, decision: decision.value,
            scheduledAt: decision.value === 'scheduled' ? Date.parse(time.value + 'Z') / 1000 : null,
            reply: message.value,
          });
          render(result);
          status.textContent = 'Resposta registrada.';
        } catch (error) {
          feedback.textContent = error instanceof Error ? error.message : 'Não foi possível registrar a resposta.';
        } finally { save.disabled = false; refresh.disabled = false; }
      });
      return form;
    }));
    status.textContent = queue.length ? `${queue.length} em análise na fila.` : 'Nenhuma solicitação pendente na fila.';
  };

  const fetchQueue = async () => {
    refresh.disabled = true;
    status.textContent = 'Carregando solicitações…';
    try { render(await api<Queue>(undefined, '?mentoringQueue=1')); }
    catch { status.textContent = 'Não foi possível carregar a fila de mentoria.'; }
    finally { refresh.disabled = false; }
  };
  refresh.addEventListener('click', fetchQueue);
  await fetchQueue();
}
