import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { WebSocket, WebSocketServer } from 'ws';

test('first audio request waits for the provider setup acknowledgment', { timeout: 6000 }, async () => {
  const provider = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(provider, 'listening');
  process.env.GOOGLE_GEMINI_BASE_URL = `http://127.0.0.1:${provider.address().port}`;
  process.env.GEMINI_API_KEY = 'local-test-only';
  delete process.env.APP_URL;
  delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
  const { default: server } = await import('../api/live.ts');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const ws = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws/live`);
  const browserEvents = [];
  ws.on('message', (data) => {
    const msg = JSON.parse(String(data));
    browserEvents.push(msg);
    if (msg.type === 'ready') ws.send(JSON.stringify({type:'text', text:'Audio check'}));
  });
  const initialProviderState = once(provider,'connection');
  try {
    await once(ws,'open');
    ws.send(JSON.stringify({type:'init',presetId:'rio',leadCallsign:'Test',proactiveVideo:false}));
    const [upstream] = await initialProviderState;
    const [setup] = await once(upstream,'message');
    assert.ok(JSON.parse(String(setup)).setup);
    const upstreamMessages = [];
    upstream.on('message', (data) => {
      const message = JSON.parse(String(data));
      upstreamMessages.push(message);
      upstream.send(JSON.stringify({serverContent:{modelTurn:{parts:[{inlineData:{mimeType:'audio/pcm;rate=24000',data:'AAABAA=='}}]},turnComplete:true}}));
    });
    // Make the observable race deterministic: hold setup after the socket opens.
    await delay(60);
    const prematureReady = browserEvents.some(m=>m.type==='ready');
    upstream.send(JSON.stringify({setupComplete:{sessionId:'local'}}));
    for(let i=0;i<30&&!browserEvents.some(m=>m.type==='audio');i++) await delay(20);
    assert.deepEqual({prematureReady, firstText:upstreamMessages[0]?.realtimeInput?.text, audio:browserEvents.find(m=>m.type==='audio')?.data},{
      prematureReady:false, firstText:'Audio check',audio:'AAABAA=='
    });
  } finally {
    ws.terminate();
    for(const socket of provider.clients) socket.terminate();
    await new Promise(resolve=>provider.close(resolve));
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
});
