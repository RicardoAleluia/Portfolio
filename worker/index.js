// Runs only for the page itself and for the films (see run_worker_first in wrangler.jsonc); all else is served as files.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // One address only: https, without www.
    if (url.protocol === 'http:' || url.hostname.startsWith('www.')) {
      url.protocol = 'https:';
      url.hostname = url.hostname.replace(/^www\./, '');
      return Response.redirect(url.href, 301);
    }
    if (!url.pathname.startsWith('/video/')) return env.ASSETS.fetch(request);

    // Films in parts: Safari does not play them otherwise.
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
    const whole = await env.ASSETS.fetch(new Request(url, { method: request.method, headers: range ? {} : request.headers }));
    const headers = new Headers(whole.headers);
    headers.set('accept-ranges', 'bytes');
    if (!range || (!range[1] && !range[2]) || whole.status !== 200 || request.method !== 'GET') return new Response(whole.body, { status: whole.status, headers });

    const data = await whole.arrayBuffer();
    const size = data.byteLength;
    const from = range[1] ? +range[1] : Math.max(0, size - +range[2]);
    const to = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    headers.set('content-range', `bytes ${from}-${to}/${size}`);
    headers.set('content-length', String(to - from + 1));
    return new Response(data.slice(from, to + 1), { status: 206, headers });
  }
};
