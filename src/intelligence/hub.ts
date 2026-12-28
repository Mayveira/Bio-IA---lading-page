export {};

type Hub = {
  adaptive: { stage: string; why: string; href: string };
  next: { title: string; why: string; href: string };
  discovery: { total: number | null; createdAt: number } | null;
  roadmap: { completed: number; total: number };
  academy: { completed: number; total: number };
  consulting: { hasDraft: boolean };
  mentoring: { stage: string; goal: string } | null;
};
const get = (id: string) => document.getElementById('hub-' + id)!;
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' });
const root = '/conta/discovery-intelligence/';
const stages: Record<string, string> = { planned: 'Planejado', practicing: 'Em prática', reviewed: 'Revisado' };
function card(title: string, text: string, linkText: string, path: string) {
  const panel = document.createElement('article');
  panel.className = 'hub-card';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const summary = document.createElement('p');
  summary.textContent = text;
  const link = document.createElement('a');
  link.href = root + path;
  link.textContent = linkText;
  panel.append(heading, summary, link);
  return panel;
}
async function load() {
  const response = await fetch('/api/account/intelligence/hub');
  if (response.status === 401) { location.assign('/conta/'); return; }
  if (!response.ok) throw new Error('Não foi possível carregar sua jornada.');
  const data = await response.json() as Hub;
  const next = get('next') as HTMLAnchorElement;
  next.href = data.next.href;
  next.textContent = data.next.title;
  get('reason').textContent = data.next.why;
  const cycle = data.discovery;
  const score = cycle ? (cycle.total === null ? 'Sem nota geral' : cycle.total + '/100') + ' · ' + date.format(cycle.createdAt * 1000)
    : 'Nenhum ciclo simulado registrado.';
  get('summary').replaceChildren(
    card('Discovery', score, 'Abrir histórico', '#cycles-title'),
    card('Roadmap', `${data.roadmap.completed} de ${data.roadmap.total} atividades concluídas`, 'Abrir roadmap', '#roadmap-title'),
    card('Academy', `${data.academy.completed} de ${data.academy.total} aulas concluídas`, 'Abrir trilha', 'academy/'),
    card('Consulting', data.consulting.hasDraft ? 'Plano simulado salvo' : 'Nenhum plano salvo.', 'Abrir plano de ação', 'consulting/'),
    card('Mentoring', data.mentoring ? stages[data.mentoring.stage] + ' · ' + data.mentoring.goal : 'Nenhum objetivo registrado.', 'Abrir plano de desenvolvimento', 'mentoring/'),
  );
  const adaptive = card('Consultoria adaptativa', data.adaptive.why, data.adaptive.stage, '');
  adaptive.querySelector('a')!.href = data.adaptive.href;
  get('summary').prepend(adaptive);
  get('content').hidden = false;
  get('status').textContent = '';
}
void load().catch(error => { get('status').textContent = error.message; });
