import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end(JSON.stringify({ ok: false }));
    return;
  }
  res.statusCode = 200;
  res.end(JSON.stringify({ ok: true, liveApiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()), transport: 'websocket' }));
}
