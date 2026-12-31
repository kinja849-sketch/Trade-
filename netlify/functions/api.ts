import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../server';

let serverPromise: Promise<number> | null = null;

function ensureInternalServerPort(): Promise<number> {
  if (!serverPromise) {
    serverPromise = new Promise<number>((resolve, reject) => {
      const server = http.createServer(app);
      server.requestTimeout = 0;
      server.headersTimeout = 120_000;
      server.keepAliveTimeout = 75_000;
      server.on('error', (err) => {
        serverPromise = null;
        reject(err);
      });
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo | null;
        if (!addr || typeof addr.port !== 'number') {
          serverPromise = null;
          reject(new Error('Failed to bind internal Express listener.'));
          return;
        }
        server.unref();
        resolve(addr.port);
      });
    });
  }
  return serverPromise;
}

export const config = {
  path: '/api/*',
};

/**
 * Netlify Functions v2 entry point wrapping the StratView Express API with zero extra dependencies.
 * Proxies Web Requests to a lazy in-process 127.0.0.1 Express server reused across warm invocations.
 */
export default async function handler(req: Request): Promise<Response> {
  const port = await ensureInternalServerPort();
  const incomingUrl = new URL(req.url);

  let pathname = incomingUrl.pathname;
  if (pathname.startsWith('/.netlify/functions/api')) {
    pathname = '/api' + pathname.slice('/.netlify/functions/api'.length);
  } else if (!pathname.startsWith('/api')) {
    pathname = '/api' + (pathname.startsWith('/') ? pathname : `/${pathname}`);
  }

  const targetUrl = `http://127.0.0.1:${port}${pathname}${incomingUrl.search}`;

  const headers = new Headers(req.headers);
  headers.delete('host');
  headers.delete('connection');
  headers.delete('content-length');
  headers.delete('transfer-encoding');
  headers.set('x-stratview-public-origin', incomingUrl.origin);

  const method = req.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const bodyBuffer = hasBody ? Buffer.from(await req.arrayBuffer()) : undefined;

  const upstream = await fetch(targetUrl, {
    method,
    headers,
    body: bodyBuffer,
    redirect: 'manual',
  });

  const respHeaders = new Headers(upstream.headers);
  respHeaders.delete('transfer-encoding');

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: respHeaders,
  });
}
