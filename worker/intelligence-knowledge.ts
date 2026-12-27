import { dimensions } from '../src/discover/content';
import type { Dimension } from '../src/discover/content';
import { HttpError, json } from './core';
import { sources } from './intelligence-scenario';

type Reference = {
  id: string; title: string; publisher: string; kind: 'autoral' | 'externa' | 'simulação';
  dimensions: readonly Dimension[]; summary: string; href: string;
};

const references: Reference[] = [
  {
    id: 'bioia-livro', title: 'Biologia da IA', publisher: 'Mayla de Oliveira Lemos', kind: 'autoral',
    dimensions: ['base', 'intelligence', 'organization'],
    summary: 'Apresentação oficial do livro e da abordagem BIO-IA™.',
    href: 'https://biologiadaia.com.br/livro/',
  },
  {
    id: 'nist-ai-rmf', title: 'AI Risk Management Framework', publisher: 'NIST', kind: 'externa',
    dimensions: ['base', 'intelligence', 'organization'],
    summary: 'Referência para governar, mapear, medir e gerenciar riscos de sistemas de IA.',
    href: 'https://www.nist.gov/itl/ai-risk-management-framework',
  },
  {
    id: 'nist-playbook', title: 'AI RMF Playbook', publisher: 'NIST', kind: 'externa',
    dimensions: ['intelligence', 'organization'],
    summary: 'Sugestões para aplicar o framework de riscos, com ações para avaliação e monitoramento.',
    href: 'https://airc.nist.gov/airmf-resources/playbook/',
  },
  {
    id: 'oecd-principles', title: 'Princípios da OCDE sobre IA', publisher: 'OCDE', kind: 'externa',
    dimensions: ['base', 'organization'],
    summary: 'Princípios internacionais sobre IA confiável, responsabilidade e valores centrados nas pessoas.',
    href: 'https://www.oecd.org/en/topics/ai-principles.html',
  },
  {
    id: 'aurora-fixture-v1', title: sources['aurora-fixture-v1'].title, publisher: 'BIO-IA™', kind: 'simulação',
    dimensions: ['base', 'intelligence', 'organization'],
    summary: sources['aurora-fixture-v1'].detail,
    href: '/conta/discovery-intelligence/#summary-title',
  },
  {
    id: 'aurora-roadmap-v1', title: sources['aurora-roadmap-v1'].title, publisher: 'BIO-IA™', kind: 'simulação',
    dimensions: ['organization'],
    summary: sources['aurora-roadmap-v1'].detail,
    href: '/conta/discovery-intelligence/#roadmap-title',
  },
];

const normalize = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function intelligenceKnowledge(request: Request) {
  if (request.method !== 'GET') throw new HttpError(404, 'Operação não encontrada.');
  const params = new URL(request.url).searchParams;
  const query = (params.get('q') ?? '').trim();
  const dimension = params.get('dimension') ?? '';
  const kind = params.get('kind') ?? '';
  if (query.length > 100 || (dimension && !dimensions.some(item => item.id === dimension)) ||
      (kind && !references.some(item => item.kind === kind)))
    throw new HttpError(400, 'Confira os filtros da biblioteca.');

  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const matches = references.filter(item => {
    if (dimension && !item.dimensions.some(id => id === dimension)) return false;
    if (kind && item.kind !== kind) return false;
    const text = normalize([item.title, item.publisher, item.summary, item.kind].join(' '));
    return tokens.every(token => text.includes(token));
  });
  return json({ version: 'knowledge-1', references: matches, dimensions: dimensions.map(({ id, title }) => ({ id, title })) });
}
