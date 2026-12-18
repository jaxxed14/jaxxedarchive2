import { guard } from '../moderation/edge.mjs';
export function onRequest({ request, env, next }) {
  return guard(request, env.JX_EDGE_KEY, request.headers.get('CF-Connecting-IP'), next);
}
