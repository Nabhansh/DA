export async function onRequest({ request, env }) {
  if (!env.VSS_BACKEND_URL || !env.VSS_BACKEND_TOKEN) {
    return new Response('Backend proxy is not configured.', { status: 503 });
  }

  const incomingUrl = new URL(request.url);
  const backendUrl = new URL(env.VSS_BACKEND_URL);
  if (
    backendUrl.protocol !== 'https:' ||
    backendUrl.username ||
    backendUrl.password ||
    backendUrl.pathname !== '/' ||
    backendUrl.search ||
    backendUrl.hash
  ) {
    return new Response('VSS_BACKEND_URL must be an HTTPS origin.', { status: 500 });
  }

  const targetUrl = new URL(
    `${incomingUrl.pathname}${incomingUrl.search}`,
    `${backendUrl.origin}/`
  );
  const proxyRequest = new Request(targetUrl, request);
  proxyRequest.headers.delete('host');
  proxyRequest.headers.set('X-VSS-Backend-Token', env.VSS_BACKEND_TOKEN);

  return fetch(new Request(proxyRequest, { redirect: 'manual' }));
}
