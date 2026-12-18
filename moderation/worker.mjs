import { guard } from './edge.mjs';
export default {
  fetch(request, env) {
    return guard(request, env.JX_EDGE_KEY, request.headers.get('CF-Connecting-IP'), () => fetch(request));
  }
};
