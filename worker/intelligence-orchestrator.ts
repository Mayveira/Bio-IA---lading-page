import { rateLimit } from './core';
import type { Env } from './core';
import { explanationGateway } from './intelligence-gateway';
import type { ExplanationContext } from './intelligence-gateway';
import { contextualReferences } from './intelligence-knowledge';
import { compareDiscoveryCycles, contextualTraining } from './intelligence-context-tools';
import type { Dimension, Track } from '../src/discover/content';
import { angles } from './intelligence-scenario';

export const orchestrationVersion = 'bio-ia-intelligence-1';
const specialists = {
  strategy: ['Estratégia e negócios', 'Relacione a decisão aos objetivos e aos critérios para avançar.'],
  architecture: ['Arquitetura e engenharia de dados', 'Identifique fontes, dependências e limites de acesso.'],
  models: ['Inteligência artificial e modelos', 'Explique como verificar critérios de teste e desempenho.'],
  automation: ['IA agêntica e automação', 'Delimite a automação, a revisão humana e condições de parada.'],
  governance: ['Governança e gestão de riscos', 'Identifique responsáveis, risco residual e evidência de controle.'],
  privacy: ['Segurança e privacidade', 'Priorize minimização de dados e controle de acesso.'],
  regulatory: ['Aspectos regulatórios', 'Explicite limites e encaminhe interpretações normativas a especialista humano.'],
  people: ['Pessoas, cultura e competências', 'Considere práticas de trabalho, responsabilidades e lacunas de competência.'],
  education: ['Educação e aprendizagem', 'Adapte a linguagem ao nível e proponha uma prática observável.'],
  transformation: ['Gestão de projetos e transformação organizacional', 'Relacione ação, entregável, dependências e evidência.'],
} as const;

export const contextualActions = {
  references: 'Recupere referências autorizadas para o contexto selecionado.',
  compare: 'Compare dois ciclos autorizados com a mesma régua.',
  training: 'Recomende uma prática da Academy para a dimensão selecionada.',
  explain: 'Explique o significado e a principal consequência.',
  importance: 'Explique por que o elemento é relevante e qual decisão ele informa.',
  impact: 'Explique o impacto para a organização fictícia, sem presumir efeitos reais.',
  risks: 'Identifique riscos, limites e condições para interromper ou encaminhar.',
  improve: 'Sugira um próximo passo e uma evidência verificável.',
  example: 'Mostre um exemplo prático no Grupo Aurora.',
  simple: 'Use linguagem simples e explique termos necessários.',
  technical: 'Aprofunde o raciocínio técnico com critérios de verificação.',
} as const;

export type Topic = keyof typeof specialists;
export type Intent = keyof typeof contextualActions;
type Context = ExplanationContext & {
  product: 'Discovery' | 'Academy' | 'Lab';
  element: string;
  intent: Intent;
  topic: Topic;
  level?: 'essencial' | 'aprofundado';
  retrieval?: { dimension: Dimension; query: string; isAdmin: boolean };
  comparison?: { track: Track; dimension: Dimension | 'total' };
  trainingDimension?: Dimension;
};

function selectSpecialist({ product, perspective, topic }: Context): Topic {
  if (product === 'Academy' || perspective === 'Educacional') return 'education';
  if (perspective === 'Regulatória') return 'regulatory';
  if (perspective === 'Humana e organizacional') return 'people';
  if (perspective === 'Governança e riscos') return 'governance';
  if (perspective === 'Executiva' || perspective === 'Estratégica' || perspective === 'Financeira') return 'strategy';
  return topic;
}

// A chamada recebe apenas o contexto que cada rota resolve a partir de material fictício autorizado.
export async function orchestrate(
  request: Request, env: Env, accountId: string, context: Context, allowModel = true,
) {
  const key = selectSpecialist(context);
  const [name, instruction] = specialists[key];
  const routing = {
    product: context.product, element: context.element, intent: context.intent, perspective: context.perspective,
    specialist: { id: key, name, version: orchestrationVersion }, version: orchestrationVersion,
  };
  if (context.intent === 'compare' && context.comparison) {
    await rateLimit(request, env, 'intelligence-context-comparison:' + accountId, 30, 'scope');
    const { track, dimension } = context.comparison;
    return { mode: 'editorial' as const, draft: null, routing, comparison: await compareDiscoveryCycles(env,accountId,track,dimension) };
  }
  if (context.intent === 'training' && context.trainingDimension)
    return { mode: 'editorial' as const, draft: null, routing, training: contextualTraining(context.trainingDimension) };
  if (context.intent === 'references' && context.retrieval) {
    await rateLimit(request, env, 'intelligence-context-references:' + accountId, 30, 'scope');
    const { dimension, query, isAdmin } = context.retrieval;
    const evidence = await contextualReferences(env, isAdmin, dimension, query);
    return { mode: 'editorial' as const, draft: null, routing, evidence };
  }
  const gateway = allowModel && !['references','compare','training'].includes(context.intent) ? explanationGateway(env) : null;
  if (!gateway) return { mode: 'editorial' as const, draft: null, routing };
  await rateLimit(request, env, 'intelligence-preview:account:' + accountId, 6, 'scope');
  await rateLimit(request, env, 'intelligence-preview:global', 60, 'scope');
  const draft = await gateway.explain({
    perspective: context.perspective,
    lens: [instruction, contextualActions[context.intent], context.level === 'essencial'
      ? 'Use exemplos introdutórios.' : context.level === 'aprofundado' ? 'Priorize critérios técnicos.' : '',
      angles[context.perspective], context.lens].filter(Boolean).join(' '),
    context: context.context,
    action: context.action,
    risk: context.risk,
  });
  return { mode: draft ? 'ai' as const : 'unavailable' as const, draft, routing };
}
