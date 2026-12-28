import { readBody } from './core';
import type { Env } from './core';
import type { Perspective } from './intelligence-scenario';

export interface ExplanationContext {
  perspective: Perspective;
  lens: string;
  context: string;
  action: string;
  risk: string;
}

type Explanation = { explanation: string; action: string; risk: string };
type ModelResult = Explanation & { model: string; totalTokens: number | null; elapsedMs: number };
interface ExplanationGateway {
  explain(context: ExplanationContext): Promise<ModelResult | null>;
}

const model = 'gpt-4.1-mini';
const maxOutputTokens = 320;
const maxResponseBytes = 16_384;
const instruction = 'Você explica exclusivamente a demonstração fictícia Grupo Aurora. Use apenas o contexto recebido. Preserve números e prazos; metas são propostas. Não invente fontes, não gere parecer jurídico e não atribua efeitos reais à metodologia. Retorne JSON com exatamente três textos curtos em português: explanation, action, risk.';

function parseDraft(value: unknown): Explanation | null {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 3) return null;
  const { explanation, action, risk } = value as Record<string, unknown>;
  const valid = (field: unknown): field is string =>
    typeof field === 'string' && field.length <= 800 && field.trim().length > 0;
  return valid(explanation) && valid(action) && valid(risk)
    ? { explanation: explanation.trim(), action: action.trim(), risk: risk.trim() }
    : null;
}

export function explanationGateway(env: Pick<Env, 'INTELLIGENCE_OPENAI_KEY'>): ExplanationGateway | null {
  const key = env.INTELLIGENCE_OPENAI_KEY?.trim();
  if (!key) return null;
  return {
    async explain({ perspective, lens, context, action, risk }) {
      try {
        const started = Date.now();
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
          body: JSON.stringify({
            model, max_completion_tokens: maxOutputTokens, store: false,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: instruction },
              { role: 'user', content: JSON.stringify({ perspective, lens, context, action, risk }) },
            ],
          }),
        });
        if (!response.ok) return null;
        const payload = JSON.parse(await readBody(response, maxResponseBytes)) as {
          choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number };
        };
        const draft = parseDraft(JSON.parse(payload.choices?.[0]?.message?.content ?? 'null'));
        if (!draft) return null;
        const tokens = payload.usage?.total_tokens;
        return {
          ...draft, model,
          totalTokens: typeof tokens === 'number' && Number.isSafeInteger(tokens) && tokens >= 0 ? tokens : null,
          elapsedMs: Date.now() - started,
        };
      } catch {
        return null;
      }
    },
  };
}
