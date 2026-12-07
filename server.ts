import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';
import { buildSystemInstruction, getPresetById, sanitizeCallsign } from './src/data/presets';
import type { PresetId } from './src/data/presets';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);

// Live API (BidiGenerateContent) requires v1beta; module-scope singleton client
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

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

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      liveApiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', (clientWs) => {
    type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;
    let session: LiveSession | null = null;
    let isClosing = false;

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

        closeSession();

        const preset = getPresetById(msg.presetId);
        const callsign = sanitizeCallsign(msg.leadCallsign);
        const systemInstruction = buildSystemInstruction(preset.id, callsign);
        const enableProactive = msg.proactiveVideo !== false;

        try {
          session = await liveAi.live.connect({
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
              onopen: () => {
                if (!isClosing) {
                  safeSend(clientWs, {
                    type: 'ready',
                    presetId: preset.id,
                    wingmanCallsign: preset.callsign,
                    voiceName: preset.voiceName,
                  });
                }
              },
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
                if (!isClosing) {
                  safeSend(clientWs, { type: 'closed' });
                }
              },
            },
          });
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Failed to connect to Gemini Live API.';
          safeSend(clientWs, { type: 'error', message });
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`UHF Co-Pilot server listening on http://localhost:${PORT}`);
  });
}

void startServer();
