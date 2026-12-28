import { criteria, rankOpportunities } from './planning';
import { cycles } from './project';
import type { Planning, Ratings } from './planning';

type Change = (operation: (planning: Planning) => Planning, form?: HTMLFormElement) => void;

export function bindPlanning(change: Change, markDirty: (form: HTMLFormElement) => void) {
  const weights = document.querySelector<HTMLFormElement>('#opportunity-weights')!;
  const opportunity = document.querySelector<HTMLFormElement>('#opportunity-form')!;
  const roadmap = document.querySelector<HTMLFormElement>('#roadmap-form')!;
  const ranking = document.querySelector('#opportunity-ranking')!;
  const timeline = document.querySelector('#roadmap-timeline')!;

  const readRatings = (data: FormData) => Object.fromEntries(criteria.map(key => [key, Number(data.get(key))])) as Ratings;
  function submit(form: HTMLFormElement, operation: (planning: Planning, data: FormData) => Planning) {
    form.addEventListener('input', () => markDirty(form));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = new FormData(form);
      change(planning => operation(planning, data), form);
    });
  }

  function upsert<T extends { id: string }>(items: T[], row: T) {
    return items.some(item => item.id === row.id) ? items.map(item => item.id === row.id ? row : item) : [...items, row];
  }

  submit(weights, (planning, data) => ({ ...planning, weights: readRatings(data) }));
  submit(opportunity, (planning, data) => ({
    ...planning,
    opportunities: upsert(planning.opportunities, { id: opportunity.dataset.editing || crypto.randomUUID(),
      name: String(data.get('name')), ratings: readRatings(data), blocker: String(data.get('blocker')) }),
  }));
  submit(roadmap, (planning, data) => {
    const id = roadmap.dataset.editing || crypto.randomUUID();
    return {
      ...planning,
      milestones: upsert(planning.milestones, {
        id, name: String(data.get('name')), cycle: Number(data.get('cycle')),
        due: String(data.get('due')), owner: String(data.get('owner')), deliverable: String(data.get('deliverable')),
        dependency: String(data.get('dependency')), done: planning.milestones.find(item => item.id === id)?.done ?? false,
      }),
    };
  });

  function edit(form: HTMLFormElement, id: string, fields: Record<string, string | number>) {
    form.dataset.editing = id;
    form.querySelector('button[type="submit"]')!.textContent = 'Salvar edição';
    for (const [key, value] of Object.entries(fields)) {
      (form.elements.namedItem(key) as HTMLInputElement).value = String(value);
    }
    markDirty(form);
    (form.elements.namedItem('name') as HTMLInputElement).focus();
  }

  function reset(form: HTMLFormElement, label: string) {
    form.reset();
    delete form.dataset.editing;
    form.querySelector('button[type="submit"]')!.textContent = label;
  }

  function entry(text: string) {
    const item = document.createElement('li');
    const body = document.createElement('p');
    body.textContent = text;
    item.append(body);
    return item;
  }
  function button(label: string, action: () => void) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.onclick = action;
    return control;
  }

  return (planning: Planning) => {
    reset(opportunity, 'Registrar oportunidade');
    reset(roadmap, 'Registrar marco');
    for (const key of criteria) {
      (weights.elements.namedItem(key) as HTMLInputElement).value = String(planning.weights[key]);
    }
    const opportunities = rankOpportunities(planning);
    ranking.replaceChildren(...(opportunities.length ? opportunities.map(row => {
      const item = entry(row.name + ' · ' + (row.score === null ? 'Eliminada: ' + row.blocker : row.score + '/100'));
      item.append(button('Editar ' + row.name, () => edit(opportunity, row.id, {
        name: row.name, blocker: row.blocker, ...row.ratings,
      })));
      item.append(button('Remover ' + row.name, () => change(data => ({
        ...data, opportunities: data.opportunities.filter(value => value.id !== row.id),
      }))));
      return item;
    }) : [entry('Nenhuma oportunidade registrada.')]));
    const milestones = [...planning.milestones].sort((a, b) => a.due.localeCompare(b.due));
    timeline.replaceChildren(...(milestones.length ? milestones.map(row => {
      const date = row.due.split('-').reverse().join('/');
      const item = entry([date, row.name, cycles[row.cycle] + ' (G' + (row.cycle + 1) + ')',
        row.done ? 'Concluído' : 'Pendente', row.owner, row.deliverable, row.dependency].filter(Boolean).join(' · '));
      const toggle = button((row.done ? 'Reabrir ' : 'Concluir ') + row.name, () => change(data => ({
        ...data, milestones: data.milestones.map(value => value.id === row.id ? { ...value, done: !value.done } : value),
      })));
      const remove = button('Remover ' + row.name, () => change(data => ({
        ...data, milestones: data.milestones.filter(value => value.id !== row.id),
      })));
      const modify = button('Editar ' + row.name, () => edit(roadmap, row.id, {
        name: row.name, cycle: row.cycle, due: row.due, owner: row.owner,
        deliverable: row.deliverable, dependency: row.dependency,
      }));
      item.append(modify, toggle, remove);
      return item;
    }) : [entry('Nenhum marco registrado.')]));
  };
}
