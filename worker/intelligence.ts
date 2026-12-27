import { intelligencePrivacy } from './intelligence-privacy';
import { intelligenceHub } from './intelligence-hub';
import { intelligenceMentoring } from './intelligence-mentoring';
import { intelligenceConsulting } from './intelligence-consulting';
import { intelligenceLab } from './intelligence-lab';
import { intelligenceAcademy } from './intelligence-academy';
import { intelligenceKnowledge } from './intelligence-knowledge';
import { exportIntelligenceCycle, intelligenceCycles } from './intelligence-cycles';
import { intelligenceProgress } from './intelligence-progress';
import { body, HttpError, json, rateLimit, sameOrigin } from './core';
import type { Env } from './core';
import { angles, indicators, phases, scenario, sources } from './intelligence-scenario';
import type { Perspective } from './intelligence-scenario';

const model = 'gpt-4.1-mini';
export const instructionsVersion = 'aurora-explain-1';

export function intelligenceEnabled(env: Env) {
  return env.INTELLIGENCE_PREVIEW === 'true' && (env.MODE === 'local' || env.MODE === 'homologacao');
}

export async function intelligenceRoute(request: Request, env: Env, route: string, accountId: string) {
  if (route === 'intelligence/privacy' || route === 'intelligence/privacy/export')
    return intelligencePrivacy(request, env, accountId, route.endsWith('/export'));
  if (route === 'intelligence/hub') return intelligenceHub(request, env, accountId);
  if (route === 'intelligence/mentoring') return intelligenceMentoring(request, env, accountId);
  if (route === 'intelligence/consulting') return intelligenceConsulting(request, env, accountId);
  if (route === 'intelligence/lab') return intelligenceLab(request, env);
  if (route === 'intelligence/academy') return intelligenceAcademy(request, env, accountId);
  if (route === 'intelligence/knowledge') return intelligenceKnowledge(request);
  if (route === 'intelligence/cycles/export') return exportIntelligenceCycle(request, env, accountId);
  if (route === 'intelligence/cycles') return intelligenceCycles(request, env, accountId);
  if (route === 'intelligence/progress') return intelligenceProgress(request, env, accountId);
  if (route === 'intelligence/gate' && request.method === 'GET') return new Response(null, { status: 204 });
  if (route === 'intelligence/scenario' && request.method === 'GET')
    return json({ ...scenario, aiAvailable: Boolean(env.INTELLIGENCE_OPENAI_KEY) });
  if (route !== 'intelligence/explain' || request.method !== 'POST')
    throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const { itemId, perspective } = await body(request);
  if (typeof itemId !== 'string' || typeof perspective !== 'string' || !Object.hasOwn(angles, perspective))
    throw new HttpError(400, 'Selecione um item e uma perspectiva válidos.');
  const indicator = indicators.find(item => item.id === itemId);
  const item = indicator ?? phases.find(item => item.id === itemId);
  if (!item) throw new HttpError(404, 'Item não encontrado.');
  const sourceId = indicator ? 'aurora-fixture-v1' : 'aurora-roadmap-v1';
  const reference = { id: sourceId, ...sources[sourceId] };
  const lens = angles[perspective as Perspective];
  const fallback = {
    explanation: item.context + ' ' + lens,
    action: item.action,
    risk: item.risk,
    reference,
    scenarioVersion: scenario.version,
    instructionsVersion,
  };

  if (!env.INTELLIGENCE_OPENAI_KEY) return json({ ...fallback, mode: 'editorial' });
  await rateLimit(request, env, 'intelligence-preview:' + accountId, 6);

  try {
    const started = Date.now();
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.INTELLIGENCE_OPENAI_KEY, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000), redirect: 'error',
      body: JSON.stringify({
        model, max_completion_tokens: 320,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Você explica exclusivamente a demonstração fictícia Grupo Aurora. Use apenas o contexto recebido. Preserve números e prazos; metas são propostas. Não invente fontes, não gere parecer jurídico e não atribua efeitos reais à metodologia. Retorne JSON com três textos curtos em português: explanation, action, risk.' },
          { role: 'user', content: JSON.stringify({ perspective, lens, context: item.context, action: item.action, risk: item.risk }) },
        ],
      }),
    });
    if (!response.ok) return json({ ...fallback, mode: 'unavailable' });
    const payload = await response.json<{ choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } }>();
    const output: unknown = JSON.parse(payload.choices?.[0]?.message?.content ?? 'null');
    if (!output || typeof output !== 'object') return json({ ...fallback, mode: 'unavailable' });
    const draft = output as Record<string, unknown>;
    if (![draft.explanation, draft.action, draft.risk].every(value => typeof value === 'string' && value.trim() && value.length <= 800))
      return json({ ...fallback, mode: 'unavailable' });
    return json({
      ...fallback, explanation: draft.explanation, action: draft.action, risk: draft.risk,
      mode: 'ai', model, totalTokens: payload.usage?.total_tokens ?? null, elapsedMs: Date.now() - started,
    });
  } catch {
    return json({ ...fallback, mode: 'unavailable' });
  }
}
