import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { WebSocket } from 'ws';

test('starts without a Gemini key and serves HTTP and WebSocket through one entry point', { timeout: 8000 }, async () => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.APP_URL;
  const { default: server } = await import('../api/live.ts');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  try {
    for (const path of ['/api/health', '/api/live']) {
      const response = await fetch(`http://127.0.0.1:${port}${path}`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true, liveApiConfigured: false });
    }
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/live`);
    try {
      await once(ws, 'open');
      const message = once(ws, 'message');
      ws.send(JSON.stringify({ type: 'init' }));
      const [data] = await message;
      const error = JSON.parse(data.toString());
      assert.equal(error.type, 'error');
      assert.match(error.message, /GEMINI_API_KEY is not configured/);
    } finally {
      ws.terminate();
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
