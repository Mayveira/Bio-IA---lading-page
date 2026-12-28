export const projectHelp = {
  name: ['Dê um nome curto que diga o que você quer melhorar.', 'Triagem assistida de solicitações internas.'],
  description: ['Em uma ou duas frases, explique o que a iniciativa vai fazer e para quem.', 'Um piloto sugere uma categoria para cada solicitação e a equipe confirma antes de encaminhar.'],
  problem: ['O que acontece hoje, quem é afetado e qual consequência isso tem?', 'A triagem é manual e os pedidos urgentes podem ficar na fila comum.'],
  purpose: ['Por que vale a pena resolver esse problema?', 'Reduzir o tempo de espera de quem precisa de atendimento.'],
  objectives: ['O que deve mudar, quanto e até quando?', 'Reduzir o tempo mediano de triagem de 10 para 7 minutos durante o piloto de quatro semanas.'],
  context: ['Descreva como o trabalho funciona hoje e em que ambiente a iniciativa será testada.', 'A equipe recebe solicitações por um formulário interno e as distribui manualmente.'],
  scope: ['Delimite quais pessoas, tarefas ou dados entram no piloto. Registre também o que fica de fora.', 'O piloto inclui pedidos internos de TI. Envios externos e decisões automáticas ficam fora.'],
  owner: ['Indique a pessoa ou equipe que acompanha o trabalho e responde pelas decisões.', 'Coordenação de operações.'],
  stakeholders: ['Quem usa, aprova ou será afetado pela mudança?', 'Equipe de atendimento, TI, privacidade e pessoas solicitantes.'],
  success: ['Que resultado e que condições precisam ser atendidos para considerar o piloto bem-sucedido?', 'Chegar a 7 minutos de mediana e manter revisão humana em todos os encaminhamentos.'],
  constraints: ['Liste regras ou limites de prazo, custo, acesso e segurança.', 'Usar somente dados autorizados, sem incluir informações pessoais no piloto.'],
  baseline: ['Qual era a situação antes do piloto? Anote a medida, o período e a fonte. Se ainda não mediu, registre como pretende medir.', 'Mediana de 10 minutos em 30 solicitações internas, medida na primeira semana.'],
} as const;

export const instrumentHelp: Record<string, readonly [string, string]> = {
  T01: ['Descreva a iniciativa em uma página. Comece pelo problema, pelas pessoas afetadas e pelo valor esperado.', 'A equipe quer reduzir atrasos na triagem. A IA sugere a categoria; uma pessoa confirma.'],
  T02: ['Liste alternativas antes de pontuar. Use a matriz em Planejamento para comparar. Registre um impedimento quando houver um requisito obrigatório pendente.', 'O envio automático fica impedido enquanto a revisão humana não estiver definida.'],
  T03: ['Para cada fonte, identifique finalidade, quem responde pelo dado, quem pode usar e por quanto tempo.', 'Chamados internos sem dados pessoais, autorizados pela equipe de operações por quatro semanas.'],
  T04: ['Descreva um caso que possa ser repetido. Separe a saída esperada da saída que você observou ao executar o teste.', 'Entrada: pedido de redefinição de senha. Saída esperada: categoria Acesso.'],
  T05: ['Compare alternativas para o mesmo problema e explique o critério que mais pesa na escolha.', 'Comparar palavras-chave com um modelo de classificação usando os mesmos chamados.'],
  T06: ['Registre hipótese, critério de sucesso e resultado observado. Se ainda não executou o teste, registre-o como planejado.', 'Hipótese: a triagem assistida reduz o tempo mantendo a revisão humana.'],
  T07: ['Descreva o caminho do dado da entrada à saída e indique onde ficam permissões, revisão e contingência.', 'Formulário → fila interna → sugestão de categoria → confirmação pela equipe.'],
  T08: ['Defina quais ações podem ocorrer, quais exigem aprovação e como alguém pode interromper ou desfazer o fluxo.', 'O agente pode sugerir uma categoria. A equipe confirma o encaminhamento.'],
  T09: ['Descreva o evento, o que o causa, a consequência e o controle. Avalie o risco residual após o controle.', 'Uma solicitação urgente é classificada incorretamente. A equipe verifica prioridades antes do envio.'],
  T10: ['Para cada condição de liberação, registre o que foi verificado e qual evidência demonstra isso.', 'A aprovação exige evidência de que o fluxo manual pode ser retomado.'],
  T11: ['Indique quem precisa aprender o quê, como será apoiado e como você acompanhará a adoção.', 'Analistas praticam a revisão de sugestões e registram dúvidas durante o piloto.'],
  T12: ['Compare os indicadores do piloto com a situação inicial. Use Cenários financeiros para calcular custos e benefícios.', 'O tempo mediano caiu de 10 para 7 minutos; a taxa de reclassificação foi acompanhada separadamente.'],
};
