import { body, epoch, HttpError, json, rateLimit, sameOrigin } from './core';
import type { Env } from './core';
import { projectLabMaturity, projectionModel } from './intelligence-lab-projection';
import { explanationGateway } from './intelligence-gateway';
import { phases } from './intelligence-scenario';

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
  {
    id: 'arquitetura', title: 'Quais dados entram no assistente?', dimension: 'base',
    briefing: 'O Grupo Aurora quer testar um assistente interno. A base disponível mistura orientações de atendimento, permissões distintas e documentos com dados pessoais. O piloto precisa demonstrar se o assistente recupera as orientações certas.',
    options: [
      {
        id: 'integral', label: 'Conectar todo o repositório e usar o piloto para descobrir problemas.',
        result: 'Há mais material para busca, mas permissões e conteúdos de origens diferentes passam a depender dos mesmos controles.',
        risk: 'Alto na simulação. Uma consulta pode recuperar informações fora do público autorizado.',
        evidence: 'Inventário de fontes e permissões, testes de acesso por perfil e revisão de dados pessoais.',
      },
      {
        id: 'selecionar', label: 'Selecionar orientações aprovadas e testar a busca por perfil.',
        result: 'O piloto permite avaliar se o assistente encontra as orientações autorizadas e em quais perguntas falta cobertura.',
        risk: 'Moderado na simulação. A curadoria precisa acompanhar mudanças de conteúdo e de permissões.',
        evidence: 'Lista de fontes aprovadas, resultados de busca por perfil e exemplos de perguntas sem resposta.',
      },
      {
        id: 'ficticios', label: 'Usar conteúdo fictício antes de conectar o acervo.',
        result: 'A equipe testa a arquitetura e as permissões com situações controladas.',
        risk: 'Baixo quanto à exposição imediata. Ainda falta verificar a qualidade da busca com o acervo autorizado.',
        evidence: 'Conjunto de casos fictícios, critérios para encerrar a simulação e plano para avaliar o acervo aprovado.',
      },
    ],
  },
];

const phaseByCase = { arquitetura: phases[0], triagem: phases[1], evidencias: phases[2] } as const;
const reference = { id: 'aurora-roadmap-v1', title: 'Grupo Aurora · plano proposto de 180 dias' };
type SavedDecision = { caseId: string; optionId: string; simulatedAt: number };

export async function intelligenceLab(request: Request, env: Env, accountId: string) {
  if (request.method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT case_id AS caseId, option_id AS optionId, simulated_at AS simulatedAt
      FROM intelligence_lab_history WHERE account_id=? AND scenario_version=?
      ORDER BY simulated_at,case_id,option_id`).bind(accountId,version).all<SavedDecision>();
    const history = results.flatMap(entry => {
      const option = cases.find(item => item.id === entry.caseId)?.options.find(item => item.id === entry.optionId);
      return option ? [{ ...entry, option, reference }] : [];
    });
    return json({
      version, demo: true, history, projectionModel,
      cases: cases.map(({ options, ...scenario }) => ({
        ...scenario, options: options.map(({ id, label }) => ({ id, label })),
      })),
    });
  }
  if (request.method !== 'POST') throw new HttpError(404, 'Operação não encontrada.');
  sameOrigin(request, env);
  const data = await body(request);
  if (data.action === 'project') return projectLabMaturity(data);
  if (data.action !== undefined && data.action !== 'guide')
    throw new HttpError(400, 'Operação inválida.');
  const { caseId, optionId, scenarioVersion, remember } = data;
  if (scenarioVersion !== version) throw new HttpError(409, 'O simulador mudou. Recarregue esta página.');
  const scenario = cases.find(item => item.id === caseId);
  const option = scenario?.options.find(item => item.id === optionId);
  if (!scenario || !option || (remember !== undefined && typeof remember !== 'boolean'))
    throw new HttpError(400, 'Selecione uma decisão válida para este caso.');
  if (data.action === 'guide') {
    const phase = phaseByCase[scenario.id as keyof typeof phaseByCase];
    const plan = { title: scenario.title, decision: option.label, owner: phase.owner, window: phase.days,
      dependency: phase.depends, action: phase.action, deliverable: phase.deliverable,
      acceptance: phase.accept, evidence: option.evidence, risk: option.risk, phaseId: phase.id };
    const fallback = { explanation: option.result, action: phase.action, risk: option.risk };
    const gateway = data.withAi === true ? explanationGateway(env) : null;
    if (!gateway) return json({ plan, guidance: fallback, mode: 'editorial', reference });
    await rateLimit(request, env, 'intelligence-preview:account:' + accountId, 6, 'scope');
    await rateLimit(request, env, 'intelligence-preview:global', 60, 'scope');
    const draft = await gateway.explain({
      perspective: 'Operacional', lens: 'Explique as implicações da decisão e proponha um primeiro passo verificável.',
      context: scenario.briefing + ' Decisão: ' + option.label + ' Consequência: ' + option.result,
      action: phase.action + ' Evidência a reunir: ' + option.evidence, risk: option.risk,
    });
    return json({ plan, guidance: draft ?? fallback, mode: draft ? 'ai' : 'unavailable', reference });
  }
  if (remember) {
    await rateLimit(request, env, 'lab-history:' + accountId, 30, 'scope');
    await env.DB.prepare(`INSERT INTO intelligence_lab_history
      (account_id,scenario_version,case_id,option_id,simulated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(account_id,scenario_version,case_id,option_id) DO NOTHING`)
      .bind(accountId,version,scenario.id,option.id,epoch()).run();
  }
  return json({ caseId: scenario.id, option, version, demo: true, reference });
}
