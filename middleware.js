import { next } from '@vercel/functions';
import { guard } from './moderation/edge.mjs';
export default function middleware(request) {
  return guard(request, process.env.JX_EDGE_KEY, request.headers.get('x-vercel-forwarded-for'), () => next());
}
