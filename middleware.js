import { guard } from './moderation/edge.mjs';

export default async function middleware(request) {
  const next = () => new Response(null, { headers: { 'x-middleware-next': '1' } });
  const key = process.env.JX_EDGE_KEY;
  if (!key) return next();
  return guard(request, key, request.headers.get('x-vercel-forwarded-for'), next);
}
