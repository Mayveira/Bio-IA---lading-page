import { body, epoch, HttpError, json, rateLimit, sameOrigin } from './core';
import type { Env } from './core';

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

export async function intelligenceAcademy(request: Request, env: Env, accountId: string) {
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT lesson_id AS id FROM intelligence_academy_completion
      WHERE account_id=? AND trail_version=?`).bind(accountId, version).all<{ id: string }>();
    const completed = new Set(results.map(({ id }) => id));
    return json({
      version, title: 'Governança de IA na prática', demo: true,
      lessons: lessons.map(({ correct: _correct, feedback: _feedback, ...lesson }) => ({
        ...lesson, complete: completed.has(lesson.id),
      })),
    });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const { lessonId, optionId, trailVersion } = await body(request);
  if (trailVersion !== version) throw new HttpError(409, 'A trilha mudou. Recarregue esta página.');
  const lesson = lessons.find(item => item.id === lessonId);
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
