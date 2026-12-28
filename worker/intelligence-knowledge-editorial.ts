import { dimensions } from '../src/discover/content';
import type { Dimension } from '../src/discover/content';
import { epoch, HttpError, json, rateLimit, uuid } from './core';
import type { Env } from './core';

export type EditorialDocument = {
  id: string; title: string; publisher: string; dimension: Dimension; content: string;
  audience: 'member' | 'admin'; status: 'draft' | 'published' | 'archived'; revision: number;
};
const columns = 'id,title,publisher,dimension,content,audience,status,revision';

export async function editorialDocuments(env: Env, isAdmin: boolean, management = false) {
  const filter = management ? '' : "WHERE status='published' AND (audience='member' OR ?=1)";
  const query = env.DB.prepare(`SELECT ${columns} FROM intelligence_knowledge_document ${filter} ORDER BY updated_at DESC,id LIMIT 100`);
  const { results } = await (management ? query : query.bind(isAdmin ? 1 : 0)).all<EditorialDocument>();
  return results;
}

export async function readEditorialDocument(env: Env, isAdmin: boolean, id: string) {
  if (!uuid.test(id)) throw new HttpError(400, 'Referência inválida.');
  const found = await env.DB.prepare(`SELECT ${columns} FROM intelligence_knowledge_document
    WHERE id=? AND status='published' AND (audience='member' OR ?=1)`)
    .bind(id,isAdmin ? 1 : 0).first<EditorialDocument>();
  if (!found) throw new HttpError(404, 'Referência indisponível.');
  return json({ document: found });
}

export async function saveEditorialDocument(request: Request, env: Env, editor: string, data: Record<string, unknown>) {
  const { id, dimension, audience, status, revision } = data;
  const text = (key: string) => typeof data[key] === 'string' ? data[key].trim() : '';
  const title = text('title');
  const publisher = text('publisher');
  const content = text('content');
  if (typeof id !== 'string' || !uuid.test(id) || !dimensions.some(item => item.id === dimension) ||
      (audience !== 'member' && audience !== 'admin') ||
      (status !== 'draft' && status !== 'published' && status !== 'archived') ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
      title.length < 3 || title.length > 120 || publisher.length < 2 || publisher.length > 100 ||
      content.length < 20 || content.length > 2400 || (revision === 0 && status !== 'draft'))
    throw new HttpError(400, 'Confira os dados da referência. Uma nova referência deve começar como rascunho.');
  await rateLimit(request, env, 'knowledge-editorial:' + editor, 40, 'scope');
  const values = [title,publisher,dimension,content,audience,status,epoch(),editor];
  const write = revision === 0
    ? env.DB.prepare(`INSERT INTO intelligence_knowledge_document
      (title,publisher,dimension,content,audience,status,updated_at,editor_id,id,revision)
      SELECT ?,?,?,?,?,?,?,?,?,1 WHERE (SELECT COUNT(*) FROM intelligence_knowledge_document)<100
      ON CONFLICT(id) DO NOTHING`).bind(...values,id)
    : env.DB.prepare(`UPDATE intelligence_knowledge_document SET title=?,publisher=?,dimension=?,content=?,audience=?,status=?,
      updated_at=?,editor_id=?,revision=revision+1 WHERE id=? AND revision=?`).bind(...values,id,revision);
  if ((await write.run()).meta.changes !== 1)
    throw new HttpError(409, 'A referência mudou ou o catálogo atingiu 100 documentos. Recarregue o catálogo.');
  return json({ document: { id,title,publisher,dimension,content,audience,status,revision: revision+1 } });
}
