type PagesContext = {
  request: Request;
  env: Record<string, string | undefined>;
  params: Record<string, string | string[]>;
};

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'authorization,content-type'
};

export async function onRequest(context: PagesContext) {
  const { request, env, params } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const targetBase = String(env.AIAGENT2_API_BASE || 'https://aiagent2.net').replace(/\/+$/, '');
  const rawPath = Array.isArray(params.path) ? params.path.join('/') : String(params.path || '');
  const sourceUrl = new URL(request.url);
  const targetUrl = new URL(`${targetBase}/${rawPath.replace(/^\/+/, '')}`);
  targetUrl.search = sourceUrl.search;

  const headers = new Headers(request.headers);
  headers.delete('host');

  const response = await fetch(targetUrl, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual'
  });

  const responseHeaders = new Headers(response.headers);
  Object.entries(CORS_HEADERS).forEach(([key, value]) => responseHeaders.set(key, value));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: responseHeaders
  });
}
