import 'dotenv/config';
import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import { buildSystemInstruction, getPresetById, sanitizeCallsign } from '../src/data/presets.js';
import type { PresetId } from '../src/data/presets.js';


// Keep the HTTP server importable even without provider credentials.
let liveAi: GoogleGenAI | undefined;
function getLiveAi(): GoogleGenAI {
  return liveAi ??= new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ClientInitMessage {
  type: 'init';
  presetId: PresetId;
  leadCallsign: string;
  proactiveVideo?: boolean;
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

type ClientWsMessage =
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

  app.get(['/api/health', '/api/live'], (_req, res) => {
    res.json({
      ok: true,
      liveApiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, maxPayload: 4 * 1024 * 1024 });

  wss.on('connection', (clientWs, request) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (!['/ws/live', '/api/live'].includes(pathname)) { clientWs.close(1008, 'Invalid endpoint'); return; }
    const origin = request.headers.origin;
    const allowed = process.env.APP_URL;
    if (allowed && origin !== new URL(allowed).origin) { clientWs.close(1008, 'Origin not allowed'); return; }
    type LiveSession = Awaited<ReturnType<GoogleGenAI['live']['connect']>>;
    let session: LiveSession | null = null;
    let isClosing = false;
    let isConnecting = false;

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
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWsMessage;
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

        if (isClosing || isConnecting) return;
        closeSession();

        const preset = getPresetById(msg.presetId);
        const callsign = sanitizeCallsign(msg.leadCallsign);
        const systemInstruction = buildSystemInstruction(preset.id, callsign);
        const enableProactive = msg.proactiveVideo !== false;

        isConnecting = true;
        let upstreamClosed = false;
        try {
          const nextSession = await getLiveAi().live.connect({
            model: 'gemini-4-live',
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
              ...(enableProactive
                ? { proactivity: { proactiveAudio: true, proactiveVideo: true } }
                : {}),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (isClosing) return;
                const content = message.serverContent;
                if (!content) return;

                if (content.interrupted) {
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
                safeSend(clientWs, { type: 'error', message: errMsg });
              },
              onclose: () => {
                upstreamClosed = true;
                if (!isClosing) {
                  safeSend(clientWs, { type: 'closed' });
                }
              },
            },
          });
          if (isClosing || upstreamClosed) {
            nextSession.close();
            return;
          }
          session = nextSession;
          safeSend(clientWs, {
            type: 'ready',
            presetId: preset.id,
            wingmanCallsign: preset.callsign,
            voiceName: preset.voiceName,
          });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Failed to connect to Gemini Live API.';
          safeSend(clientWs, { type: 'error', message });
        } finally {
          isConnecting = false;
        }
        return;
      }

      if (!session) return;

      try {
        if (msg.type === 'audio' && msg.data) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && msg.data) {
          session.sendRealtimeInput({
            video: { data: msg.data, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && msg.text.trim()) {
          session.sendRealtimeInput({ text: msg.text.trim() });
        } else if (msg.type === 'update_context') {
          const preset = getPresetById(msg.presetId);
          const systemInstruction = buildSystemInstruction(preset.id, msg.leadCallsign);
          if (typeof session.sendContextUpdate === 'function') {
            session.sendContextUpdate({ systemInstruction });
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to transmit to Live API.';
        safeSend(clientWs, { type: 'error', message });
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      closeSession();
    });

    clientWs.on('error', () => {
      isClosing = true;
      closeSession();
    });
  });

  return server;
}
