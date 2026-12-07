export const gates = [
  ['Propósito e viabilidade', ['Problema e propósito definidos', 'Viabilidade avaliada']],
  ['Dados e conhecimento', ['Fontes e autorizações registradas', 'Qualidade e retenção avaliadas']],
  ['Inteligência e avaliação', ['Alternativas comparadas', 'Critérios de avaliação verificados']],
  ['Arquitetura e autonomia', ['Arquitetura revisada', 'Autonomia, permissões e supervisão definidas']],
  ['Segurança e liberação', ['Segurança e qualidade revisadas', 'Contingência e reversibilidade verificadas']],
  ['Valor e evolução', ['Resultados comparados ao baseline', 'Decisão de escala fundamentada']],
] as const;
export const gateStatuses = ['Pendente', 'Em revisão', 'Aprovado', 'Aprovado com condições', 'Não aprovado'] as const;
export interface GateDecision {
  gate: number;
  state: typeof gateStatuses[number];
  checks: boolean[];
  blocker: boolean;
  owner: string;
  rationale: string;
  conditions: string;
  pending: string;
  evidence: string;
  at: string;
}

export function checkGate(decision: GateDecision) {
  const definition = gates[decision.gate];
  if (!definition || definition[1].length !== decision.checks.length) throw new Error('Critérios inválidos.');
  if (!decision.owner.trim() || !decision.rationale.trim()) throw new Error('Informe responsável e justificativa.');
  if (decision.state === 'Aprovado' || decision.state === 'Aprovado com condições') {
    if (decision.blocker || !decision.checks.every(Boolean)) {
      throw new Error('Resolva riscos críticos e critérios obrigatórios antes de aprovar.');
    }
    if (!decision.evidence.trim()) throw new Error('Informe a evidência da aprovação.');
  }
  if (decision.state === 'Aprovado com condições' && !decision.conditions.trim()) throw new Error('Informe as condições.');
}
