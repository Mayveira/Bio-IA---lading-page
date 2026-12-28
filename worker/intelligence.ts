import { explanationGateway } from './intelligence-gateway';
import { contextualActions, orchestrate } from './intelligence-orchestrator';
import type { Dimension } from '../src/discover/content';
import type { Intent, Topic } from './intelligence-orchestrator';
import { intelligencePrivacy } from './intelligence-privacy';
import { intelligenceHub } from './intelligence-hub';
import { intelligenceMentoring } from './intelligence-mentoring';
import { intelligenceConsulting } from './intelligence-consulting';
import { intelligenceLab } from './intelligence-lab';
import { academyVideo, intelligenceAcademy } from './intelligence-academy';
import { intelligenceKnowledge } from './intelligence-knowledge';
import { exportIntelligenceCycle, intelligenceCycles } from './intelligence-cycles';
import { intelligenceProgress } from './intelligence-progress';
import { body, HttpError, json, sameOrigin } from './core';
import type { Env } from './core';
import { angles, indicators, phases, scenario, sources } from './intelligence-scenario';
import type { Perspective } from './intelligence-scenario';

export const instructionsVersion = 'aurora-explain-2';

export function intelligenceEnabled(env: Env) {
  return env.INTELLIGENCE_PREVIEW === 'true' && (env.MODE === 'local' || env.MODE === 'homologacao');
}

export async function intelligenceRoute(request: Request, env: Env, route: string, accountId: string, isAdmin = false) {
  if (route === 'intelligence/privacy' || route === 'intelligence/privacy/export')
    return intelligencePrivacy(request, env, accountId, route.endsWith('/export'));
  if (route === 'intelligence/hub') return intelligenceHub(request, env, accountId);
  if (route === 'intelligence/mentoring') return intelligenceMentoring(request, env, accountId, isAdmin);
  if (route === 'intelligence/consulting') return intelligenceConsulting(request, env, accountId, isAdmin);
  if (route === 'intelligence/lab') return intelligenceLab(request, env, accountId);
  if (route === 'intelligence/academy/video') return academyVideo(request, env);
  if (route === 'intelligence/academy') return intelligenceAcademy(request, env, accountId);
  if (route === 'intelligence/knowledge') return intelligenceKnowledge(request, env, accountId, isAdmin);
  if (route === 'intelligence/cycles/export') return exportIntelligenceCycle(request, env, accountId);
  if (route === 'intelligence/cycles') return intelligenceCycles(request, env, accountId);
  if (route === 'intelligence/progress') return intelligenceProgress(request, env, accountId);
  if (route === 'intelligence/gate' && request.method === 'GET') return new Response(null, { status: 204 });
  if (route === 'intelligence/scenario' && request.method === 'GET')
    return json({ ...scenario, aiAvailable: Boolean(explanationGateway(env)) });
  if (route !== 'intelligence/explain' || request.method !== 'POST')
    throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const { itemId, perspective, intent = 'explain', track = 'organization' } = await body(request);
  if (typeof itemId !== 'string' || typeof perspective !== 'string' || !Object.hasOwn(angles, perspective) ||
      typeof intent !== 'string' || !Object.hasOwn(contextualActions, intent) ||
      (intent === 'compare' && track !== 'organization' && track !== 'individual'))
    throw new HttpError(400, 'Selecione um item e uma perspectiva válidos.');
  const indicator = indicators.find(item => item.id === itemId);
  const item = indicator ?? phases.find(item => item.id === itemId);
  if (!item) throw new HttpError(404, 'Item não encontrado.');
  const sourceId = indicator ? 'aurora-fixture-v1' : 'aurora-roadmap-v1';
  const reference = { id: sourceId, ...sources[sourceId] };
  const lens = angles[perspective as Perspective];
  const topicByItem: Record<string, Topic> = {
    governanca:'governance', inventario:'architecture', revisao:'models',
    inventariar:'architecture', controlar:'automation', reavaliar:'transformation',
  };
  const editorial = intent === 'risks' ? item.risk : intent === 'improve' ? item.action : item.context;
  const fallback = {
    explanation: editorial + ' ' + lens,
    action: item.action,
    risk: item.risk,
    reference,
    scenarioVersion: scenario.version,
    instructionsVersion,
  };

  const scopeByItem: Record<string, { dimension: Dimension; query: string }> = {
    governanca: { dimension:'base', query:'governança riscos' },
    inventario: { dimension:'base', query:'inventário finalidade' },
    revisao: { dimension:'intelligence', query:'revisão monitoramento' },
    inventariar: { dimension:'base', query:'inventário finalidade' },
    controlar: { dimension:'intelligence', query:'revisão monitoramento' },
    reavaliar: { dimension:'organization', query:'maturidade avaliação' },
  };
  const contextSource = scopeByItem[item.id];
  const { draft, mode, routing, evidence, comparison, training } = await orchestrate(request, env, accountId, {
    product: 'Discovery', element: item.id, intent: intent as Intent, topic: topicByItem[item.id],
    perspective: perspective as Perspective, lens: '', context: item.context, action: item.action, risk: item.risk,
    retrieval: intent === 'references' ? { ...contextSource, isAdmin } : undefined,
    comparison: intent === 'compare' ? { track: track === 'individual' ? 'individual' : 'organization',
      dimension: item.id === 'governanca' ? 'total' : contextSource.dimension } : undefined,
    trainingDimension: intent === 'training' ? contextSource.dimension : undefined,
  });
  if (intent === 'references') return json({ mode, routing, evidence, scenarioVersion: scenario.version, instructionsVersion });
  if (intent === 'compare') return json({ mode, routing, comparison });
  if (intent === 'training') return json({ mode, routing, training });
  return json({ ...fallback, ...draft, mode, routing });
}
