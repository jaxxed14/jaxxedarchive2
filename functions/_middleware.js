import { access } from '../moderation/access.mjs';
import { rng } from '../rng/server.mjs';

export function onRequest(context) {
  if (new URL(context.request.url).pathname === '/api/rng') return rng(context);
  return access(context);
}
