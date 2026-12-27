export const perspectives = [
  'Executiva', 'Estratégica', 'Técnica', 'Operacional', 'Financeira',
  'Regulatória', 'Governança e riscos', 'Humana e organizacional', 'Educacional',
] as const;
export type Perspective = typeof perspectives[number];

export const sources = {
  'aurora-fixture-v1': {
    title: 'Grupo Aurora · premissas da demonstração',
    detail: 'Cenário fictício criado para homologação. O valor 32/100 é uma premissa e não foi calculado por um questionário real.',
  },
  'aurora-roadmap-v1': {
    title: 'Grupo Aurora · plano proposto de 180 dias',
    detail: 'Atividades, riscos e metas simulados para explorar a experiência. Exigem avaliação humana antes de uso real.',
  },
} as const;

export const indicators = [
  { id: 'governanca', label: 'Governança de IA', current: 32, target: 65, unit: '/100',
    context: 'A governança tem maturidade inicial fictícia de 32/100. A meta de 65/100 é proposta para uma nova avaliação no dia 180.',
    action: 'Defina uma pessoa responsável e revise a maturidade com evidências independentes no dia 180.',
    risk: 'As decisões sobre IA podem ficar sem responsável e sem rastreabilidade.' },
  { id: 'inventario', label: 'Iniciativas no inventário', current: 2, target: 8, unit: ' de 10',
    context: 'No cenário, duas de dez iniciativas conhecidas estão registradas. A meta é registrar pelo menos oito.',
    action: 'Registre finalidade, responsável, situação, dados utilizados e dependências de cada iniciativa.',
    risk: 'Iniciativas fora do inventário podem ficar sem avaliação de risco.' },
  { id: 'revisao', label: 'Casos críticos revisados', current: 0, target: 6, unit: ' de 6',
    context: 'Seis casos simulados exigem revisão humana. Nenhum tem revisão documentada no ponto de partida.',
    action: 'Exija validação documentada e defina quando cada caso deve ser suspenso ou escalado.',
    risk: 'Uma saída incorreta pode chegar ao processo sem que alguém detecte ou corrija o erro.' },
] as const;

export const phases = [
  { id: 'inventariar', label: 'Dar visibilidade às iniciativas', days: 'Dias 1–30', priority: 'Alta',
    owner: 'Liderança de governança', depends: 'Designar a liderança responsável', deliverable: 'Inventário e responsáveis',
    evidence: 'Inventário aprovado com finalidade, responsável e classificação de risco.',
    accept: 'Pelo menos 8 das 10 iniciativas registradas e com responsável.',
    context: 'Reunir as equipes, levantar iniciativas conhecidas e definir quem decide sobre cada uma.',
    action: 'Faça uma oficina de inventário e valide o registro com as áreas envolvidas.',
    risk: 'Inventário incompleto pode omitir casos de risco elevado.',
    training: 'Oficina proposta de inventário, responsabilidade e classificação de risco.' },
  { id: 'controlar', label: 'Aplicar controles aos casos críticos', days: 'Dias 31–90', priority: 'Alta',
    owner: 'Riscos e responsáveis pelos processos', depends: 'Inventário inicial validado', deliverable: 'Registros de revisão humana',
    evidence: 'Registros assinados de revisão, testes e critérios de parada.',
    accept: 'Os 6 casos críticos têm revisão documentada e uma rota de escalonamento.',
    context: 'Aplicar controles com base na criticidade e documentar o papel da revisão humana.',
    action: 'Teste o fluxo de escalonamento com um caso simulado antes de formalizar o controle.',
    risk: 'Revisores podem aprovar sem critérios consistentes.',
    training: 'Exercício proposto de revisão humana e teste de critérios de escalonamento.' },
  { id: 'reavaliar', label: 'Mensurar e reavaliar', days: 'Dias 91–180', priority: 'Média',
    owner: 'Comitê de governança', depends: 'Controles executados e evidências reunidas', deliverable: 'Relatório comparativo',
    evidence: 'Resultado versionado da nova avaliação e vínculo com as evidências revisadas.',
    accept: 'Nova avaliação realizada com a mesma régua ou com diferenças metodológicas explicitadas.',
    context: 'Revisar os controles, aplicar um novo diagnóstico e comparar as evidências. A meta de 65/100 permanece proposta.',
    action: 'Agende uma reavaliação e registre quais evidências sustentam cada mudança de nota.',
    risk: 'Tratar entregas concluídas como aumento de maturidade pode distorcer o diagnóstico.',
    training: 'Sessão proposta sobre indicadores e reavaliação baseada em evidências.' },
] as const;

export const scenario = { name: 'Grupo Aurora', demo: true, version: 'aurora-1', indicators, phases, perspectives, sources };

export const angles: Record<Perspective, string> = {
  Executiva: 'Para a liderança, a decisão é definir quem responde pelo avanço e qual evidência o comitê vai cobrar na próxima revisão.',
  Estratégica: 'Trate esta lacuna como uma dependência da expansão de IA. Enquanto ela estiver aberta, priorize os casos em que a equipe consegue demonstrar controle.',
  Técnica: 'Use evidências verificáveis e versionadas. Para cada controle, registre entrada, resultado esperado, resultado observado e quem validou.',
  Operacional: 'Inclua a atividade na rotina da equipe. Defina quem registra a evidência, quem revisa e para onde vão as exceções.',
  Financeira: 'Estime primeiro o tempo da equipe e o custo de revisão. Qualquer projeção de economia depende de uma linha de base medida, ainda ausente no cenário.',
  Regulatória: 'Registre a finalidade, as responsabilidades e os critérios de revisão para análise qualificada. O indicador simulado não permite concluir conformidade regulatória.',
  'Governança e riscos': 'Associe o risco a um responsável e a uma condição de reavaliação. Leve ao comitê as exceções cuja evidência ainda não permita decidir.',
  'Humana e organizacional': 'Combine a definição de papéis com uma prática supervisionada. Quem usa a solução precisa saber como pedir ajuda ou interromper uma ação.',
  Educacional: 'Use um caso fictício de triagem de solicitações. Peça à equipe que identifique quem responde pelo uso da IA e qual evidência demonstraria que a revisão foi feita.',
};
