/** Respuesta JSON con caché corta en navegador y CDN para no saturar Mongo con el polling del front. */
export function json(data: unknown, options: { status?: number; ttl?: number } = {}): Response {
  const { status = 200, ttl = 0 } = options;
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' };
  if (status === 200 && ttl > 0) {
    headers['cache-control'] = `public, max-age=${ttl}`;
    headers['netlify-cdn-cache-control'] = `public, s-maxage=${ttl}, stale-while-revalidate=${ttl}`;
  } else {
    headers['cache-control'] = 'no-store';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export function serverError(err: unknown): Response {
  console.error(err);
  return json({ error: 'server_error' }, { status: 500 });
}
