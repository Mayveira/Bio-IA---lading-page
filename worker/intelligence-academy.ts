import { body, epoch, HttpError, json, rateLimit, sameOrigin } from './core';
import type { Env } from './core';
import { assessment, passingScore, study } from './intelligence-academy-content';
import { explanationGateway } from './intelligence-gateway';
import { recommendNextStep } from './intelligence-recommendation';
import type { CycleResult } from './intelligence-recommendation';
import { scenario } from './intelligence-scenario';

export const version = 'aurora-academy-1';
const lessons = [
  {
    id: 'inventario', title: 'Inventário e responsabilidades', dimension: 'base',
    competency: 'Registrar as iniciativas de IA e identificar quem responde por elas.',
    content: 'No Grupo Aurora, comece registrando a finalidade, os dados utilizados, a área responsável e as dependências de cada iniciativa. Esse inventário ajuda a identificar quais casos precisam de revisão antes de avançar.',
    question: 'Qual registro ajuda mais a decidir quem deve revisar uma iniciativa?',
    options: [
      { id: 'ferramenta', label: 'Apenas o nome da ferramenta e quando ela foi contratada.' },
      { id: 'finalidade', label: 'A finalidade, os dados usados, o responsável e as dependências.' },
      { id: 'quantidade', label: 'Apenas o número de pessoas que usaram a ferramenta.' },
    ],
    correct: 'finalidade',
    feedback: 'Com finalidade, dados, responsável e dependências, a equipe consegue encaminhar a iniciativa para a revisão adequada.',
  },
  {
    id: 'revisao', title: 'Revisão humana em casos críticos', dimension: 'intelligence',
    competency: 'Definir quando revisar uma saída de IA e como tratar uma exceção.',
    content: 'Nos casos críticos do cenário, a equipe precisa de critérios de aceitação e parada. Quem revisa deve saber o que conferir, como documentar a decisão e quando encaminhar a exceção.',
    question: 'O que deve acontecer se um caso crítico não atender aos critérios de aceitação?',
    options: [
      { id: 'media', label: 'Liberar a saída se a média dos testes anteriores for alta.' },
      { id: 'registro', label: 'Apenas copiar a saída para uma planilha depois da liberação.' },
      { id: 'escalonar', label: 'Pausar a liberação, registrar a evidência e encaminhar o caso ao responsável.' },
    ],
    correct: 'escalonar',
    feedback: 'Pausar, registrar e encaminhar preserva a evidência e dá ao responsável a oportunidade de revisar a decisão.',
  },
  {
    id: 'reavaliacao', title: 'Reavaliação com evidências', dimension: 'organization',
    competency: 'Comparar ciclos de maturidade usando uma régua consistente.',
    content: 'Uma atividade concluída demonstra execução. Para medir a evolução da maturidade, reúna as evidências e faça nova avaliação com a mesma versão do instrumento e do cálculo.',
    question: 'O que permite comparar a evolução entre dois ciclos?',
    options: [
      { id: 'comparavel', label: 'Duas avaliações com evidências e as mesmas versões do instrumento e do cálculo.' },
      { id: 'automatico', label: 'Somar pontos automaticamente a cada tarefa concluída.' },
      { id: 'meta', label: 'Usar a meta do roadmap como nota final.' },
    ],
    correct: 'comparavel',
    feedback: 'Avaliações com a mesma régua e evidências tornam a comparação interpretável. O andamento do roadmap acompanha a execução.',
  },
];

export const lessonCount = lessons.length;

const certificate = (env: Env, accountId: string) => env.DB.prepare(
  `SELECT certificate_id AS id, score, issued_at AS issuedAt, name FROM intelligence_academy_certificate
    JOIN member_accounts ON member_accounts.id=account_id
    WHERE account_id=? AND trail_version=?`,
).bind(accountId, version).first<{ id: string; score: number; issuedAt: number; name: string }>();

async function completedLessons(env: Env, accountId: string) {
  const { results } = await env.DB.prepare(`SELECT lesson_id AS id FROM intelligence_academy_completion
    WHERE account_id=? AND trail_version=?`).bind(accountId, version).all<{ id: string }>();
  return new Set(results.map(({ id }) => id));
}

export async function intelligenceAcademy(request: Request, env: Env, accountId: string) {
  if (request.method === 'GET') {
    const [completed, issued, cycle] = await Promise.all([
      completedLessons(env, accountId),
      certificate(env, accountId),
      env.DB.prepare(`SELECT result, track FROM intelligence_demo_cycles
        WHERE account_id=? AND scenario_version=? ORDER BY sequence DESC LIMIT 1`)
        .bind(accountId, scenario.version).first<{ result: string; track: string }>(),
    ]);
    const priority = cycle && recommendNextStep(JSON.parse(cycle.result) as CycleResult);
    return json({
      version, title: 'Governança de IA na prática', demo: true,
      recommendation: priority ? { ...priority, track: cycle?.track } : null,
      video: env.ACADEMY_VIDEO_KEY ? '/api/account/intelligence/academy/video' : null,
      passingScore, certificate: issued,
      assessment: assessment.map(({ id, text, options }) => ({ id, text, options })),
      lessons: lessons.map(({ correct: _correct, feedback: _feedback, ...lesson }) => ({
        ...lesson, ...study[lesson.id as keyof typeof study], complete: completed.has(lesson.id),
      })),
    });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const { action, answers, lessonId, optionId, level, trailVersion } = await body(request);
  if (trailVersion !== version) throw new HttpError(409, 'A trilha mudou. Recarregue esta página.');
  if (action === 'assessment') {
    if (!Array.isArray(answers) || answers.length !== assessment.length ||
        !assessment.every((item, index) => Number.isInteger(answers[index]) && item.options[answers[index]]))
      throw new HttpError(400, 'Responda a todas as questões com opções válidas.');
    const completed = await completedLessons(env, accountId);
    if (!lessons.every(item => completed.has(item.id)))
      throw new HttpError(409, 'Conclua todas as aulas para fazer a avaliação final.');
    await rateLimit(request, env, 'intelligence-academy-assessment:' + accountId, 6, 'scope');
    const feedback = assessment.map((item, index) => ({
      id: item.id, correct: item.answer === answers[index], explanation: item.feedback,
    }));
    const score = feedback.filter(item => item.correct).length * 100 / assessment.length;
    if (score >= passingScore) await env.DB.prepare(`INSERT INTO intelligence_academy_certificate
      (account_id,trail_version,certificate_id,score,issued_at) VALUES (?,?,?,?,?)
      ON CONFLICT(account_id,trail_version) DO NOTHING`)
      .bind(accountId, version, crypto.randomUUID(), score, epoch()).run();
    return json({ score, feedback, certificate: await certificate(env, accountId) });
  }
  const lesson = lessons.find(item => item.id === lessonId);
  if (action === 'tutor') {
    if (!lesson || (level !== 'essencial' && level !== 'aprofundado'))
      throw new HttpError(400, 'Selecione uma aula e um nível válidos.');
    const unit = study[lesson.id as keyof typeof study];
    const fallback = { explanation: level === 'essencial' ? lesson.content : unit.advanced, action: unit.practice };
    const gateway = explanationGateway(env);
    if (!gateway) return json({ ...fallback, mode: 'editorial' });
    await rateLimit(request, env, 'intelligence-preview:account:' + accountId, 6, 'scope');
    await rateLimit(request, env, 'intelligence-preview:global', 60, 'scope');
    const draft = await gateway.explain({
      perspective: 'Educacional', lens: level === 'essencial' ? 'Explique para quem está começando.' : 'Aprofunde tecnicamente a competência da aula.',
      context: lesson.content + ' ' + unit.advanced, action: unit.practice, risk: 'Use apenas o cenário didático.',
    });
    return draft
      ? json({ explanation: draft.explanation, action: draft.action, mode: 'ai', model: draft.model })
      : json({ ...fallback, mode: 'unavailable' });
  }
  if (action !== undefined) throw new HttpError(400, 'Operação inválida.');
  if (!lesson || !lesson.options.some(item => item.id === optionId))
    throw new HttpError(400, 'Selecione uma opção válida.');
  await rateLimit(request, env, 'intelligence-academy:' + accountId, 24);
  if (optionId !== lesson.correct) return json({
    correct: false, feedback: 'Releia a competência e a situação da aula. Depois, tente outra opção.',
  });
  await env.DB.prepare(`INSERT INTO intelligence_academy_completion (account_id,trail_version,lesson_id,completed_at)
    VALUES (?,?,?,?) ON CONFLICT(account_id,trail_version,lesson_id) DO NOTHING`)
    .bind(accountId, version, lesson.id, epoch()).run();
  return json({ correct: true, feedback: lesson.feedback });
}

export async function academyVideo(request: Request, env: Env) {
  if (request.method !== 'GET' || !env.ACADEMY_VIDEO_KEY)
    throw new HttpError(404, 'Vídeo indisponível.');
  const metadata = await env.BOOKS.head(env.ACADEMY_VIDEO_KEY);
  if (!metadata?.size || metadata.httpMetadata?.contentType !== 'video/mp4')
    throw new HttpError(404, 'Vídeo indisponível.');
  const headers = new Headers({
    'Accept-Ranges': 'bytes', 'Content-Type': 'video/mp4',
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  });
  const rangeHeader = request.headers.get('Range');
  const match = rangeHeader?.match(/^bytes=(\d*)-(\d*)$/);
  const offset = match?.[1] ? Number(match[1]) : Math.max(0, metadata.size - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(Number(match[2]), metadata.size - 1) : metadata.size - 1;
  if (rangeHeader && (!match || !Number.isSafeInteger(offset) || offset > end)) {
    headers.set('Content-Range', `bytes */${metadata.size}`);
    return new Response(null, { status: 416, headers });
  }
  const length = rangeHeader ? end - offset + 1 : metadata.size;
  const file = await env.BOOKS.get(env.ACADEMY_VIDEO_KEY, {
    onlyIf: { etagMatches: metadata.etag },
    ...(rangeHeader ? { range: { offset, length } } : {}),
  });
  if (!file || !('body' in file)) throw new HttpError(404, 'Vídeo indisponível.');
  headers.set('Content-Length', String(length));
  if (rangeHeader) headers.set('Content-Range', `bytes ${offset}-${end}/${metadata.size}`);
  return new Response(file.body, { status: rangeHeader ? 206 : 200, headers });
}
