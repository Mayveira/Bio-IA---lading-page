import { approvedQuestionnaire } from '../src/discover/content';
import { evaluate, profileFor, validateAnswers } from '../src/discover/scoring';
import { onRequest as pagesProxy } from '../functions/api/[[path]]';
import worker from '../worker/index';
import { pixCode, pixDetails } from '../worker/pix';
import type { Env } from '../worker/core';

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/__test_discover_scores') {
      return request.json<{ answers: unknown }>().then(({ answers }) => {
        const bank = approvedQuestionnaire.items;
        if (!validateAnswers(answers, bank, 'individual')) return new Response(null, { status: 400 });
        return Response.json({
          assessment: evaluate(bank, 'individual', answers),
          boundaries: [0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map(profileFor),
        });
      });
    }
    if (pathname.startsWith('/__test_launch/')) {
      const url = new URL(request.url);
      url.pathname = pathname.slice('/__test_launch'.length);
      const mode = url.searchParams.get('build');
      const terms = 'a'.repeat(64);
      const privacy = 'b'.repeat(64);
      const production = {
        ...env,
        MODE: 'producao',
        PIX_ENABLED: 'false',
        TERMS_VERSION: terms,
        PRIVACY_VERSION: privacy,
      };
      return pagesProxy({
        request: new Request(url, request),
        env: {
          ASSETS: {
            fetch: async () =>
              Response.json({
                terms: mode === 'approved' ? terms : mode === 'old' ? 'c'.repeat(64) : null,
                privacy: mode ? privacy : null,
              }),
          },
          COMMERCE: {
            fetch: async (incoming: Parameters<typeof worker.fetch>[0]) => worker.fetch(incoming, production),
          },
        },
      } as unknown as Parameters<typeof pagesProxy>[0]);
    }
    if (pathname === '/__test_tick') {
      return worker
        .scheduled(undefined as unknown as ScheduledController, env)
        .then(() => new Response(null, { status: 204 }));
    }
    if (pathname === '/__test_pix') {
      const id = 'df78bb25-9f34-4b37-a2ae-389ca4547f9f';
      const configuration = {
        ...env,
        MODE: 'producao',
        PIX_RECEIVER_NAME: 'NOME TESTE',
        PIX_RECEIVER_CITY: 'SAO PAULO',
      };
      return pixDetails(id, 12345, configuration).then((result) =>
        Response.json({
          ...result,
          withoutBeneficiary: pixCode(id, 12345, env),
        }),
      );
    }
    return worker.fetch(request, env);
  },
} satisfies ExportedHandler<Env>;
