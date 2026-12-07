import worker from '../worker/index';
import { pixCode, pixDetails } from '../worker/pix';
import type { Env } from '../worker/core';

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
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
