import 'dotenv/config';
import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import { sanitizeCallsign } from '../src/data/presets.js';
import { buildStationInstruction, normalizeStation, getStationPreset } from '../src/data/playerStations.js';
import type { PresetId } from '../src/data/presets.js';


// Do not initialize the SDK at cold start: Preview may not have a key.
function createLiveClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('Gemini Live is not configured.');
  return new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
}

function allowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  const candidates = [process.env.APP_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL];
  return candidates.some(value => {
    if (!value) return false;
    try {
      return new URL(value.includes('://') ? value : 'https://' + value).origin === origin;
    } catch { return false; }
  });
}

interface ClientInitMessage {
  type: 'init';
  presetId: PresetId;
  leadCallsign: string;
  proactiveVideo?: boolean;
  stationContext?: unknown;
}

interface ClientAudioMessage {
  type: 'audio';
  data: string;
}

interface ClientVideoMessage {
  type: 'video';
  data: string;
}

interface ClientTextMessage {
  type: 'text';
  text: string;
}

interface ClientUpdateContextMessage {
  type: 'update_context';
  presetId: PresetId;
  leadCallsign: string;
}

type SceneControlMessage = { type: 'scene_check' | 'feed_stop' } | { type: 'watch_mode'; enabled: boolean };

type ClientWsMessage =
  | SceneControlMessage
  | ClientInitMessage
  | ClientAudioMessage
  | ClientVideoMessage
  | ClientTextMessage
  | ClientUpdateContextMessage;

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function createLiveServer(): http.Server {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get(['/api/live', '/ws/live', '/api/health', '/'], (_req, res) => {
    res.json({
      ok: true,
      transport: 'websocket',
      liveApiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      stationProtocol: 3,
      sceneCheck: true,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, maxPayload: 4 * 1024 * 1024 });

  wss.on('connection', (clientWs, request) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (!['/ws/live', '/api/live'].includes(pathname)) { clientWs.close(1008, 'Invalid endpoint'); return; }
    if (!allowedOrigin(request.headers.origin)) { clientWs.close(1008, 'Origin not allowed'); return; }
    if (wss.clients.size > 8) { clientWs.close(1013, 'Server busy'); return; }
    type LiveSession = Awaited<ReturnType<GoogleGenAI['live']['connect']>>;
    let session: LiveSession | null = null;
    let isClosing = false;
    let initialized = false;
    let setupComplete = false;
    let watchEnabled = false;
    let lastFrameAt = 0;
    let lastUserInput = 0;
    let lastSceneCheck = 0;
    let busyUntil = 0;
    let lastFrameData = '';
    const askScene = (automatic: boolean) => {
      const now = Date.now();
      if (!session || !setupComplete || !lastFrameAt || now - lastFrameAt > 5000) {
        if (!automatic) safeSend(clientWs, { type: 'error', message: 'No current simulator frame. Share your game window first.' });
        return;
      }
      if (now < busyUntil || (automatic && (now - lastUserInput < 8000 || now - lastSceneCheck < 20000))) {
        if (!automatic) safeSend(clientWs, { type: 'error', message: 'Radio is busy. Try again after the current turn.' });
        return;
      }
      lastSceneCheck = now;
      busyUntil = now + 20000;
      session.sendRealtimeInput({ text: automatic ? 'Simulator scene check: report only a clear new non-operational status observation from the latest shared game frame, using the selected fictional radio speaker. If nothing new is readable, remain silent if possible; do not speculate.' : 'Simulator scene report: briefly describe the latest shared game frame and broad scenario status, using the selected fictional radio speaker. Say what is unknown. No real-world operational instructions.' });
      safeSend(clientWs, { type: 'scene_requested', automatic });
    };
    const deadline = setTimeout(() => clientWs.close(1000, 'Session expired'), 4 * 60 * 1000);
    let windowStart = Date.now();
    let messageCount = 0;
    let messageBytes = 0;

    const closeSession = () => {
      if (session) {
        try {
          session.close();
        } catch {
          // ignore close errors
        }
        session = null;
      }
    };

    clientWs.on('message', async (raw) => {
      if (Date.now() - windowStart >= 1000) { windowStart = Date.now(); messageCount = 0; messageBytes = 0; }
      const size = Array.isArray(raw) ? raw.reduce((n, b) => n + b.length, 0) : raw.byteLength;
      if (++messageCount > 100 || (messageBytes += size) > 6 * 1024 * 1024) { clientWs.close(1008, 'Rate limit exceeded'); return; }
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWsMessage;
        if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') throw new Error('Invalid message');
      } catch {
        safeSend(clientWs, { type: 'error', message: 'Invalid WebSocket JSON payload.' });
        return;
      }

      if (msg.type === 'init') {
        if (!process.env.GEMINI_API_KEY) {
          safeSend(clientWs, {
            type: 'error',
            message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
          });
          return;
        }

        if (initialized) { safeSend(clientWs, { type: 'error', message: 'Reconnect to start another session.' }); return; }
        if (typeof msg.presetId !== 'string' || typeof msg.leadCallsign !== 'string') { safeSend(clientWs, { type: 'error', message: 'Invalid session settings.' }); return; }
        initialized = true;

        const context = normalizeStation(msg.stationContext);
        const preset = getStationPreset(context);
        const callsign = sanitizeCallsign(msg.leadCallsign);
        const enableProactive = msg.proactiveVideo === true;
        watchEnabled = enableProactive;
        const systemInstruction = buildStationInstruction(context, callsign, true) + '\nAutomatic scene checks are explicitly requested by the application. Otherwise respond to player messages; do not start unrelated turns.';

        try {
          const liveAi = createLiveClient();
          const connected = await liveAi.live.connect({
            model: process.env.GEMINI_LIVE_MODEL || 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: preset.voiceName,
                  },
                },
              },
              systemInstruction,
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
            callbacks: {
              onopen: () => {},
              onmessage: (message: LiveServerMessage) => {
                if (isClosing) return;
                if (message.setupComplete && !setupComplete) {
                  setupComplete = true;
                  safeSend(clientWs, { type: 'ready', presetId: preset.id, wingmanCallsign: preset.callsign, voiceName: preset.voiceName });
                }
                const content = message.serverContent;
                if (!content) return;

                if (content.interrupted) {
                  busyUntil = 0;
                  safeSend(clientWs, { type: 'interrupted' });
                }

                if (content.inputTranscription?.text) {
                  safeSend(clientWs, {
                    type: 'inputTranscript',
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  safeSend(clientWs, {
                    type: 'outputTranscript',
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend(clientWs, {
                      type: 'audio',
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.turnComplete) {
                  busyUntil = 0;
                  safeSend(clientWs, { type: 'turnComplete' });
                }
              },
              onerror: (err: unknown) => {
                const errMsg =
                  err instanceof Error
                    ? err.message
                    : typeof err === 'object' && err !== null && 'message' in err
                      ? String((err as { message: unknown }).message)
                      : 'Gemini Live API stream error.';
                console.warn('Gemini Live stream error', errMsg.replaceAll(process.env.GEMINI_API_KEY || '\u0000', '[redacted]'));
                safeSend(clientWs, { type: 'error', message: 'Gemini Live stream error. Check the server logs.' });
              },
              onclose: () => {
                if (!isClosing) {
                  safeSend(clientWs, { type: 'closed' });
                }
              },
            },
          });
          if (isClosing || clientWs.readyState !== WebSocket.OPEN) connected.close();
          else session = connected;
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Failed to connect to Gemini Live API.';
          console.warn('Gemini Live initialization failed', message.replaceAll(process.env.GEMINI_API_KEY || '\u0000', '[redacted]'));
          safeSend(clientWs, { type: 'error', message: 'Gemini Live could not initialize. Check server logs.' });
          clientWs.close(1011, 'Live initialization failed');
        }
        return;
      }

      if (!session || !setupComplete) return;

      try {
        if (msg.type === 'audio' && typeof msg.data === 'string') {
          lastUserInput = Date.now();
          busyUntil = lastUserInput + 4000;
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && typeof msg.data === 'string') {
          const now = Date.now();
          if (now - lastFrameAt < 1000 || msg.data.length > 2 * 1024 * 1024) return;
          const changed = msg.data !== lastFrameData;
          session.sendRealtimeInput({ video: { data: msg.data, mimeType: 'image/jpeg' } });
          lastFrameAt = now;
          lastFrameData = msg.data;
          safeSend(clientWs, { type: 'frame_ack' });
          if (watchEnabled && changed) askScene(true);
        } else if (msg.type === 'feed_stop') {
          lastFrameAt = 0;
          lastFrameData = '';
        } else if (msg.type === 'watch_mode') {
          watchEnabled = msg.enabled === true;
        } else if (msg.type === 'scene_check') {
          askScene(false);
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          lastUserInput = Date.now();
          busyUntil = lastUserInput + 20000;
          session.sendRealtimeInput({ text: msg.text.trim().slice(0, 2000) });
        } else if (msg.type === 'update_context' && typeof msg.presetId === 'string' && typeof msg.leadCallsign === 'string') {
          safeSend(clientWs, { type: 'error', message: 'Reconnect the radio to change player station or callsign.' });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to transmit to Live API.';
        safeSend(clientWs, { type: 'error', message: message.replaceAll(process.env.GEMINI_API_KEY || '\u0000', '[redacted]') });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      clearTimeout(deadline);
      closeSession();
    });

    clientWs.on('error', () => {
      isClosing = true;
      clearTimeout(deadline);
      closeSession();
    });
  });

  return server;
}
