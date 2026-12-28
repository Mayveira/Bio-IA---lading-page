import approved from './questionnaire-v1.json';
import { readingMap } from './reading';
import type { ReadingTopic } from './reading';

export const dimensions = [
  { id: 'base', title: 'Base', color: '#56846a' },
  { id: 'intelligence', title: 'Inteligência', color: '#397ea5' },
  { id: 'organization', title: 'Organização', color: '#8974ab' },
] as const;

export const tracks = [
  {
    id: 'individual',
    title: 'Perfil individual de IA',
    description: 'Reflita sobre como você aprende, usa e avalia ferramentas de IA.',
  },
  {
    id: 'organization',
    title: 'Maturidade organizacional de IA',
    description: 'Avalie um projeto ou processo de IA da sua equipe.',
  },
] as const;

export type Dimension = (typeof dimensions)[number]['id'];
export type Track = (typeof tracks)[number]['id'];
export type Item = readonly [question: string, action: string, measurement: string, topic: ReadingTopic];
export type Questionnaire = Record<Track, Record<Dimension, readonly Item[]>>;

export function validBank(items: Questionnaire) {
  return tracks.every(({ id }) =>
    dimensions.every(({ id: dimension }) => items[id]?.[dimension]?.length === 5),
  );
}

export const levels = ['Explorador', 'Aprendiz', 'Conector', 'Integrador', 'Estrategista'] as const;
export const scoringVersion = 'discover-1';

export const scale = [
  { value: '0', label: '0 · Ainda não' },
  { value: '1', label: '1 · Em nível inicial' },
  { value: '2', label: '2 · Em parte' },
  { value: '3', label: '3 · Na maior parte' },
  { value: '4', label: '4 · De forma consistente' },
  { value: 'na', label: 'Não sei avaliar / não se aplica' },
] as const;

function isItem(item: unknown): item is Item {
  return (
    Array.isArray(item) &&
    item.length === 4 &&
    item.every((part) => typeof part === 'string' && !!part.trim()) &&
    Object.hasOwn(readingMap, item[3])
  );
}

function loadApproved() {
  const raw = approved.items;
  const known = tracks.every(({ id }) =>
    dimensions.every(({ id: dimension }) => {
      const group = raw[id]?.[dimension];
      return group?.length === 5 && group.every(isItem);
    }),
  );
  if (!known) throw new Error('Questionário BIO-IA inválido.');
  return { version: approved.version, items: raw as unknown as Questionnaire };
}

export const approvedQuestionnaire = loadApproved();

export const profileDescriptions = {
  Explorador: 'O início de uma jornada de descobertas.',
  Aprendiz: 'Construindo fundamentos e ampliando conhecimentos.',
  Conector: 'Conectando conhecimento, tecnologia e oportunidades.',
  Integrador: 'Transformando conhecimento em aplicação prática.',
  Estrategista: 'Consolidando uma visão integrada, crítica e orientada a valor.',
};
