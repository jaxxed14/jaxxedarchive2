import { access } from '../moderation/access.mjs';
import { rng } from '../rng/server.mjs';
import { ai } from '../jaxxed-ai/server.mjs';
import { geometry } from '../jumpinggeometry/server.mjs';

export function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  if (path === '/api/rng') return rng(context);
  if (path === '/api/ai') return ai(context);
  if (path === '/api/geometry') return geometry(context);
  return access(context);
}
