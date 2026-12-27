import { parsePlanning } from './planning';
import type { Planning } from './planning';
import { parseScenarioPlans } from './finance';
import type { ScenarioPlans } from './finance';
import { checkGate, gates, gateStatuses } from './gates';
import type { GateDecision } from './gates';
import { instruments } from './instruments';

export const fields = {
  name: 'Nome', description: 'Descrição', problem: 'Problema', purpose: 'Propósito',
  objectives: 'Objetivos', context: 'Contexto', scope: 'Escopo', owner: 'Responsável',
  stakeholders: 'Partes interessadas', success: 'Critérios de sucesso', constraints: 'Restrições',
  baseline: 'Baseline',
} as const;

export const cycles = ['Descoberta e DNA', 'Alimentação e memória', 'Cérebro e sentidos',
  'Sistema nervoso e músculos', 'Sistema imunológico', 'Piloto, pessoas e valor'] as const;

export const statuses = ['Em andamento', 'Concluída', 'Arquivada'] as const;
export const recordKinds = ['Risco', 'Evidência', 'Decisão', 'Indicador'] as const;
type Fields = Record<keyof typeof fields, string>;
export interface ProjectRecord {
  id: string;
  kind: typeof recordKinds[number];
  text: string;
  owner: string;
  date: string;
}
export interface Initiative {
  id: string;
  fields: Fields;
  status: typeof statuses[number];
  cycle: number;
  created: string;
  updated: string;
  revision: number;
  records: ProjectRecord[];
  gates: GateDecision[];
  planning?: Planning;
  financial?: ScenarioPlans;
  responses: Record<string, Record<string, string>>;
}

const keys = Object.keys(fields) as (keyof Fields)[];
const text = (value: unknown): value is string => typeof value === 'string' && value.length <= 4000;
const date = (value: unknown): value is string => typeof value === 'string' && value.length === 24 &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const uuid = (value: unknown): value is string => typeof value === 'string' &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Estrutura de backup inválida.');
  return value as Record<string, unknown>;
}

export function newInitiative(): Initiative {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), fields: Object.fromEntries(keys.map(key => [key, ''])) as Fields,
    status: 'Em andamento', cycle: 0, created: now, updated: now, revision: 1, records: [], responses: {}, gates: [], financial: {}, planning: parsePlanning(undefined),
  };
}

export function parseBackup(input: string): Initiative {
  if (input.length > 2_000_000) throw new Error('O backup excede o limite de 2 MB.');
  const backup = object(JSON.parse(input));
  if (backup.format !== 'bio-ia-toolkit' || backup.version !== 1) throw new Error('Formato ou versão de backup incompatível.');
  const project = object(backup.project);
  const data = object(project.fields);
  if (!keys.every(key => text(data[key])) || !String(data.name).trim() ||
      !uuid(project.id) || !date(project.created) || !date(project.updated) ||
      !statuses.some(status => status === project.status) ||
      typeof project.revision !== 'number' || !Number.isSafeInteger(project.revision) || project.revision < 1 ||
      typeof project.cycle !== 'number' || !Number.isInteger(project.cycle) ||
      project.cycle < 0 || project.cycle >= cycles.length ||
      !Array.isArray(project.records) || project.records.length > 200) throw new Error('Prontuário inválido.');

  const ids = new Set<string>();
  const records = project.records.map(item => {
    const { id, kind, text: description, owner, date: created } = object(item);
    const validKind = recordKinds.find(value => value === kind);
    if (!uuid(id) || ids.has(id) || !validKind || !text(description) || !description.trim() ||
        !text(owner) || !date(created)) throw new Error('Registro inválido ou duplicado.');
    ids.add(id);
    return { id, kind: validKind, text: description, owner, date: created };
  });
  const responses = Object.fromEntries(Object.entries(object(project.responses ?? {})).map(([id, entry]) => {
    const values = Object.entries(object(entry));
    const definition = instruments.find(item => item.id === id);
    const keys = new Set(definition?.fields.map((_, index) => 'f' + index));
    if (!definition || !values.every(([key, value]) => keys.has(key) && text(value))) {
      throw new Error('Resposta de instrumento inválida.');
    }
    return [id, Object.fromEntries(values) as Record<string, string>];
  }));
  const decisions = project.gates ?? [];
  if (!Array.isArray(decisions) || decisions.length > 200) throw new Error('Histórico de gates inválido.');
  const history = decisions.map(item => {
    const { gate, state, checks, blocker, owner, rationale, conditions, pending, evidence, at } = object(item);
    const validState = gateStatuses.find(value => value === state);
    if (typeof gate !== 'number' || !Number.isInteger(gate) || gate < 0 || gate >= gates.length || !validState ||
        !Array.isArray(checks) || !checks.every(value => typeof value === 'boolean') ||
        typeof blocker !== 'boolean' || !text(owner) || !text(rationale) || !text(conditions) ||
        !text(pending) || !text(evidence) || !date(at)) throw new Error('Decisão de gate inválida.');
    const decision = { gate, state: validState, checks, blocker, owner, rationale, conditions, pending, evidence, at };
    checkGate(decision);
    return decision;
  });
  return {
    id: project.id, fields: Object.fromEntries(keys.map(key => [key, data[key]])) as Fields,
    status: statuses.find(status => status === project.status)!, cycle: project.cycle,
    created: project.created, updated: project.updated, revision: project.revision, records, responses, gates: history,
    financial: parseScenarioPlans(project.financial),
    planning: parsePlanning(project.planning),
  };
}

export function backup(project: Initiative): string {
  return JSON.stringify({ format: 'bio-ia-toolkit', version: 1, project }, null, 2);
}

export function copyInitiative(project: Initiative, name = project.fields.name): Initiative {
  const fresh = newInitiative();
  return { ...structuredClone(project), id: fresh.id, status: fresh.status,
    created: fresh.created, updated: fresh.updated, revision: 1,
    records: project.records.map(record => ({ ...record, id: crypto.randomUUID() })),
    fields: { ...project.fields, name } };
}
