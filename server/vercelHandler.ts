import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from './app.js';

/**
 * Normalizes incoming Vercel serverless URLs so Express always receives `/api/...`
 * whether invoked via `api/[...path].ts`, `api/index.ts`, or a rewrite with `__route`/`path`.
 */
export function normalizeVercelApiUrl(rawUrl: string | undefined): string {
  const input = rawUrl || '/api';
  const [pathnameRaw, searchRaw] = input.split('?');
  const params = new URLSearchParams(searchRaw || '');

  const forwardedSegment = params.get('__route') || params.get('path');
  if (forwardedSegment !== null) {
    params.delete('__route');
    params.delete('path');
    const cleanSeg = forwardedSegment.replace(/^\/+/, '');
    const remainingQs = params.toString();
    const base = cleanSeg ? `/api/${cleanSeg}` : '/api';
    return remainingQs ? `${base}?${remainingQs}` : base;
  }

  let normalizedPath = pathnameRaw || '/api';
  if (normalizedPath === '/' || normalizedPath === '') {
    normalizedPath = '/api';
  } else if (!normalizedPath.startsWith('/api')) {
    normalizedPath = `/api${normalizedPath.startsWith('/') ? '' : '/'}${normalizedPath}`;
  }

  const qs = params.toString();
  return qs ? `${normalizedPath}?${qs}` : normalizedPath;
}

export function handleVercelApiRequest(req: IncomingMessage, res: ServerResponse) {
  try {
    req.url = normalizeVercelApiUrl(req.url);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    const app = createApiApp();
    return app(req as any, res as any);
  } catch (err: any) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.end(
        JSON.stringify({
          error: err?.message || 'Intelligence engine initialization failed on serverless runtime.',
          code: 'SERVERLESS_INIT_ERROR',
        })
      );
    }
  }
}
