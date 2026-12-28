import { dimensions } from '../src/discover/content';
import type { Dimension } from '../src/discover/content';
import { body, HttpError, json, rateLimit, sameOrigin } from './core';
import type { Env } from './core';
import { editorialDocuments, readEditorialDocument, saveEditorialDocument } from './intelligence-knowledge-editorial';
import { sources } from './intelligence-scenario';

type Reference = {
  id: string; title: string; publisher: string; kind: 'autoral' | 'externa' | 'simulação';
  dimensions: readonly Dimension[]; summary: string; href: string; revision?: number;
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

const stopWords = new Set(['como','qual','quais','para','por','que','com','dos','das','uma','sobre','quero','posso','de','em','no','na','um','e','o','a','os','as','do','da']);
const aliases: Record<string, string[]> = {
  riscos: ['risco','riscos','risk'], risco: ['risco','riscos','risk'],
  maturidade: ['maturidade','avaliacao','diagnostico'],
  supervisionar: ['supervisao','revisao','monitoramento'],
  confiavel: ['confiavel','confianca','responsabilidade'],
};

function findAnswer(question: string, candidates: Reference[]) {
  const terms = [...new Set(normalize(question).match(/[a-z0-9]+/g) ?? [])]
    .filter(term => term.length >= 3 && !stopWords.has(term));
  const hits = candidates.map(item => {
    const title: string[] = normalize(item.title).match(/[a-z0-9]+/g) ?? [];
    const content: string[] = normalize(item.summary).match(/[a-z0-9]+/g) ?? [];
    const score = terms.reduce((total, term) => {
      const options = Object.hasOwn(aliases, term) ? aliases[term] : [term];
      return total + (options.some(word => title.includes(word)) ? 2 : options.some(word => content.includes(word)) ? 1 : 0);
    }, 0);
    return { item, score };
  }).filter(hit => hit.score >= Math.max(1, Math.ceil(terms.length / 2)))
    .sort((a,b) => b.score - a.score).slice(0,3);
  return { mode: hits.length ? 'extractive' : 'insufficient',
    citations: hits.map(({item}) => ({ id:item.id, title:item.title, publisher:item.publisher, kind:item.kind,
      href:item.href, revision:item.revision, excerpt:item.summary.length > 420 ? item.summary.slice(0, 419) + '…' : item.summary })) };
}

export async function intelligenceKnowledge(request: Request, env: Env, accountId: string, isAdmin: boolean) {
  const params = new URL(request.url).searchParams;
  if (request.method === 'POST') {
    sameOrigin(request, env);
    const data = await body(request);
    if (data.action === 'save') {
      if (!isAdmin) throw new HttpError(403, 'Acesso editorial restrito.');
      return saveEditorialDocument(request, env, accountId, data);
    }
    if (data.action !== 'ask' || typeof data.question !== 'string' || data.question.trim().length < 3 || data.question.length > 240)
      throw new HttpError(400, 'Informe uma pergunta de 3 a 240 caracteres.');
    await rateLimit(request, env, 'knowledge-answer:' + accountId, 30, 'scope');
    return json(findAnswer(data.question, await availableReferences(env, isAdmin)));
  }
  if (request.method !== 'GET') throw new HttpError(404, 'Operação não encontrada.');
  if (params.has('editorial')) {
    if (!isAdmin) throw new HttpError(403, 'Acesso editorial restrito.');
    return json({ documents: await editorialDocuments(env, isAdmin, true) });
  }
  const document = params.get('document');
  if (document !== null) return readEditorialDocument(env, isAdmin, document);
  const query = (params.get('q') ?? '').trim();
  const dimension = params.get('dimension') ?? '';
  const kind = params.get('kind') ?? '';
  if (query.length > 100 || (dimension && !dimensions.some(item => item.id === dimension)) ||
      (kind && !references.some(item => item.kind === kind)))
    throw new HttpError(400, 'Confira os filtros da biblioteca.');

  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  const matches = (await availableReferences(env,isAdmin)).filter(item => {
    if (dimension && !item.dimensions.some(id => id === dimension)) return false;
    if (kind && item.kind !== kind) return false;
    const text = normalize([item.title, item.publisher, item.summary, item.kind].join(' '));
    return tokens.every(token => text.includes(token));
  }).map(item => item.href.startsWith('?document=')
    ? { ...item, summary: item.summary.slice(0,180) + (item.summary.length > 180 ? '…' : '') } : item);
  return json({ version: 'knowledge-2', canEdit: isAdmin, references: matches,
    dimensions: dimensions.map(({ id, title }) => ({ id, title })) });
}

async function availableReferences(env: Env, isAdmin: boolean): Promise<Reference[]> {
  const documents = await editorialDocuments(env, isAdmin);
  return [...references, ...documents.map(item => ({
    id: item.id, title: item.title, publisher: item.publisher, kind: 'autoral' as const,
    dimensions: [item.dimension], summary: item.content,
    href: '?document=' + item.id, revision: item.revision,
  }))];
}

export async function contextualReferences(env: Env, isAdmin: boolean, dimension: Dimension, query: string) {
  const eligible = (await availableReferences(env, isAdmin))
    .filter(item => item.dimensions.includes(dimension) && item.id !== 'bioia-livro');
  const answer = findAnswer(query, eligible);
  return { ...answer, citations: answer.citations.map(item => ({
    ...item, href: item.href.startsWith('?document=') ? '/conta/discovery-intelligence/knowledge/' + item.href : item.href,
  })) };
}
