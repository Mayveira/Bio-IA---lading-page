export interface InstrumentDefinition {
  id: string;
  title: string;
  cycle: number;
  fields: readonly string[];
}

const list = (value: string) => value.split('|');
const definitions = [
  ['BIO-IA™ Canvas', 'Problema|Propósito|Objetivos|Requisitos|Dados necessários|Pessoas|Inteligência candidata|Integrações|Conhecimento|Ações permitidas|Riscos|Valor esperado'],
  ['Opportunity Matrix & Business Case', 'Casos de uso|Impacto|Viabilidade|Complexidade|Riscos|Dependências|Baseline|Alternativas|Investimentos|Benefícios esperados|Critérios de priorização'],
  ['Data & Knowledge Canvas', 'Fontes de dados|Finalidade|Responsáveis|Qualidade|Classificação|Autorizações|Atualização|Retenção|Linhagem|Conhecimento|Restrições de acesso'],
  ['Evaluation Dataset', 'Identificador do teste|Cenário|Entrada|Resultado esperado|Evidência de referência|Critério de aceitação|Resultado observado|Status|Severidade da falha'],
  ['Intelligence Selector', 'Alternativas comparadas|Qualidade|Adequação|Custo|Latência|Segurança|Explicabilidade|Viabilidade'],
  ['AI Evaluation Lab', 'Hipóteses|Experimentos|Modelos|Versões|Dataset|Métricas|Limiares de aceitação|Resultados|Evidências|Limitações|Decisão tecnológica'],
  ['Architecture Canvas', 'Componentes|Fluxos|Fontes|Modelos|APIs|Integrações|MCP|RAG|Identidades|Permissões|Observabilidade|Disponibilidade|Contingência'],
  ['Agent & Automation Canvas', 'Objetivo|Escopo|Orquestrador|Modelos|Ferramentas|Agent Skills|Memória|Contexto|Ações autorizadas|Ações proibidas|Limites de autonomia|Aprovação humana|Identidade|Permissões|Fallback|Rollback|Monitoramento|Limites de custo'],
  ['Governance & Risk Matrix', 'Identificação do risco|Causa|Evento|Consequência|Probabilidade|Impacto|Risco inerente|Controle|Evidência|Responsável|Risco residual|Plano de tratamento|Prazo|Status|Autoridade de aprovação'],
  ['Safety & Release Checklist', 'Segurança|Privacidade|Testes adversariais|Controle de acesso|Supervisão humana|Avaliação de qualidade|Incidentes|Contingência|Reversibilidade|Evidências|Critérios de liberação|Aprovação'],
  ['Human & AI Readiness', 'Papéis|Competências humanas|Competências para utilização de IA|Lacunas|Treinamento|Comunicação|Adoção|Gestão de mudanças|Responsabilidades|Indicadores de evolução'],
  ['Value & Performance Dashboard', 'Baseline|Qualidade|Adoção|Produtividade|Custos|Riscos|Valor financeiro|Valor operacional|Resultados qualitativos|ROI|Payback|Indicadores do piloto|Decisão de escala'],
] as const;

export const instruments = definitions.map(([title, labels], index): InstrumentDefinition => ({
  id: 'T' + String(index + 1).padStart(2, '0'), title,
  cycle: Math.floor(index / 2), fields: list(labels),
}));

export const guidance: Record<string, string> = {
  T02: 'Registre pesos, critérios eliminatórios e justificativas junto das alternativas.',
  T05: 'Considere solução sem IA, regras, automação, machine learning, modelos preditivos, LLMs, IA generativa, visão computacional, modelos especializados e abordagens híbridas.',
  T06: 'Registre apenas testes executados. Em RAG, acompanhe recuperação, relevância, fundamentação e citações. Para agentes, acompanhe sucesso, ações indevidas, falhas, custo e reversibilidade.',
  T08: 'Agent Skills são extensões técnicas. Registre competências humanas no T11 e explicite quem aprova ações fora do escopo.',
};
