export {};

const get = (id: string) => document.getElementById('privacy-' + id)!;
const root = '/api/account/intelligence/privacy';
const categories = {
  cycles: 'Ciclos de diagnóstico simulados',
  roadmap: 'Registros de andamento do roadmap',
  academy: 'Aulas concluídas',
  academyCertificates: 'Certificados de homologação',
  consulting: 'Planos simulados de consultoria',
  consultingInitiatives: 'Iniciativas simuladas de consultoria',
  consultingMeasurements: 'Histórico de medições do Consulting',
  consultingReviews: 'Revisões de evidências do Consulting',
  mentoringAssessments: 'Avaliações de competências do Mentoring',
  mentoringSimulations: 'Simulações de liderança do Mentoring',
  mentoringRequests: 'Solicitações de mentoria humana',
  labHistory: 'Decisões exploradas no Lab',
  mentoring: 'Planos simulados de desenvolvimento',
} as const;

async function load() {
  const response = await fetch(root);
  if (response.status === 401) { location.assign('/conta/'); return; }
  if (!response.ok) throw new Error('Não foi possível consultar os registros.');
  const data = await response.json() as { counts: Record<keyof typeof categories, number>; pageSize: number };
  const counts = Object.entries(categories).map(([key, label]) => {
    const row = document.createElement('div');
    const name = document.createElement('dt');
    name.textContent = label;
    const total = document.createElement('dd');
    total.textContent = new Intl.NumberFormat('pt-BR').format(data.counts[key as keyof typeof categories]);
    row.append(name, total);
    return row;
  });
  get('counts').replaceChildren(...counts);
  const pages = Math.max(1, Math.ceil(Math.max(...Object.values(data.counts)) / data.pageSize));
  const downloads = get('downloads');
  const link = document.createElement('a');
  link.className = 'btn';
  downloads.append(link);
  const updateLink = (page: number) => {
    link.href = root + '/export?' + new URLSearchParams({ page: String(page) });
    link.textContent = pages === 1 ? 'Baixar JSON' : `Baixar parte ${page} de ${pages}`;
  };
  updateLink(1);
  if (pages > 1) {
    const label = document.createElement('label');
    label.textContent = 'Parte do arquivo';
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = String(pages);
    input.value = '1';
    input.addEventListener('change', () => {
      const selected = input.valueAsNumber;
      if (Number.isInteger(selected) && selected >= 1 && selected <= pages) updateLink(selected);
    });
    label.append(input);
    downloads.prepend(label);
  }
  get('data').hidden = false;
  get('status').textContent = '';
}
void load().catch(error => { get('status').textContent = error.message; });
