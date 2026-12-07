import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function officialAsset(name: string) {
  return existsSync(resolve('public', 'oficial', name)) ? '/oficial/' + name : undefined;
}
