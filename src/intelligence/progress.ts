export const statuses = {
  pending: 'A fazer',
  active: 'Em andamento',
  complete: 'Concluída',
} as const;

export type ActivityStatus = keyof typeof statuses;

export interface ActivityProgress {
  phaseId: string;
  status: ActivityStatus;
  evidence: string;
  revision: number;
}

export const evidenceLimit = 600;
