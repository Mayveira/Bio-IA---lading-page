import { body, HttpError, json, sameOrigin } from './core';
import type { Env } from './core';

const version = 'aurora-lab-1';
const cases = [
  {
    id: 'triagem', title: 'Quando liberar a triagem com IA?', dimension: 'intelligence',
    briefing: 'O Grupo Aurora quer usar IA para classificar solicitações internas. Os testes cobriram casos comuns, mas a equipe ainda não avaliou erros graves nem definiu como interromper o processo.',
    options: [
      {
        id: 'liberar', label: 'Liberar a triagem para todas as equipes.',
        result: 'A equipe mede o uso rapidamente, mas um encaminhamento incorreto pode passar despercebido.',
        risk: 'Alto na simulação. O alcance da liberação amplia a exposição enquanto os controles ainda são desconhecidos.',
        evidence: 'Testes de erros graves e registros do procedimento de interrupção.',
      },
      {
        id: 'piloto', label: 'Fazer um piloto limitado com revisão humana e critério de parada.',
        result: 'O piloto gera evidências em menor escala, com revisão antes de encaminhar casos incertos.',
        risk: 'Moderado na simulação. A revisão depende de capacidade e critérios claros.',
        evidence: 'Registro das correções humanas, taxa de encaminhamentos incorretos e um teste de interrupção.',
      },
      {
        id: 'pausar', label: 'Adiar o piloto para preparar os testes e a supervisão.',
        result: 'A equipe reduz a exposição imediata, mas adia o aprendizado com o uso real.',
        risk: 'Baixo na implantação imediata. Ainda existe risco de atraso se a pausa ficar sem prazo.',
        evidence: 'Plano de testes, responsável pela revisão e data da decisão sobre o piloto.',
      },
    ],
  },
  {
    id: 'evidencias', title: 'Como demonstrar evolução?', dimension: 'organization',
    briefing: 'O Grupo Aurora concluiu parte do roadmap. A liderança precisa apresentar o progresso e entender se a maturidade de IA evoluiu desde o ciclo anterior.',
    options: [
      {
        id: 'concluidas', label: 'Somar pontos à nota conforme as atividades concluídas.',
        result: 'O relatório fica pronto rapidamente, mas mistura execução com maturidade.',
        risk: 'Alto na simulação. Entregas podem ter sido concluídas sem demonstrar que os controles funcionam.',
        evidence: 'Verificação dos controles e avaliação comparável, além do registro de atividades.',
      },
      {
        id: 'reavaliar', label: 'Verificar as evidências e repetir a avaliação com a mesma régua.',
        result: 'A liderança consegue discutir a execução e a maturidade usando indicadores distintos.',
        risk: 'Moderado na simulação. A comparação ainda depende da qualidade e da cobertura das evidências.',
        evidence: 'Resultados das duas avaliações, versão do instrumento e evidências usadas por dimensão.',
      },
      {
        id: 'relatar', label: 'Relatar apenas a execução e marcar a reavaliação para o próximo ciclo.',
        result: 'A comunicação informa o que foi entregue e registra que a evolução ainda será medida.',
        risk: 'Baixo para interpretação imediata. A decisão sobre maturidade permanece adiada.',
        evidence: 'Lista de entregáveis aceitos e data da reavaliação.',
      },
    ],
  },
];

export async function intelligenceLab(request: Request, env: Env) {
  if (request.method === 'GET') return json({
    version, demo: true,
    cases: cases.map(({ options, ...scenario }) => ({
      ...scenario, options: options.map(({ id, label }) => ({ id, label })),
    })),
  });
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const { caseId, optionId, scenarioVersion } = await body(request);
  if (scenarioVersion !== version) throw new HttpError(409, 'O simulador mudou. Recarregue esta página.');
  const scenario = cases.find(item => item.id === caseId);
  const option = scenario?.options.find(item => item.id === optionId);
  if (!scenario || !option) throw new HttpError(400, 'Selecione uma decisão válida para este caso.');
  return json({
    caseId: scenario.id, option, version, demo: true,
    reference: { id: 'aurora-roadmap-v1', title: 'Grupo Aurora · plano proposto de 180 dias' },
  });
}
