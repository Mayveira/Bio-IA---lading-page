import { createHash } from 'node:crypto';
import { getEntry } from '../policy';

function version(page: 'condicoes' | 'privacidade') {
  const content = getEntry(page)?.trim();
  return content ? createHash('sha256').update(content).digest('hex') : null;
}

export function GET() {
  return Response.json({ terms: version('condicoes'), privacy: version('privacidade') });
}
