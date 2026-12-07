import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function officialAsset(...names: string[]) {
  const name = names.find((candidate) => existsSync(resolve('public', 'oficial', candidate)));
  return name ? '/oficial/' + name : undefined;
}
