export const bookLaunchDate = '4 de janeiro de 2027';

export const beneficiaries = {
  abrace: 'Abrace',
  'casa-azul-felipe-augusto': 'Casa Azul Felipe Augusto',
  'casa-de-ismael': 'Casa de Ismael',
} as const;

export type Beneficiary = keyof typeof beneficiaries;

export function isBeneficiary(value: unknown): value is Beneficiary {
  return typeof value === 'string' && Object.hasOwn(beneficiaries, value);
}
