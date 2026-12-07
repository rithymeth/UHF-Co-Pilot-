import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LEAD_CALLSIGN,
  getPresetById,
  sanitizeCallsign,
  type PresetId,
  type QuickChip,
  type VoiceId,
} from './data/presets';
import { UhfRxPlayer, type DspSettings } from './audio/radioDsp';
import { TxMicEngine } from './audio/txMicEngine';
import type { MediaResolutionOption, NormalizedCropRect } from './utils/frameMath';
import {
  buildMissionLogExport,
  formatClockTimestamp,
  formatElapsedTime,
  formatExportFilename,
  generateSessionId,
  shouldTriggerSpacePtt,
  type CommsDirection,
  type CommsLogEntry,
  type TranscriptSource,
} from './utils/missionLog';
import { TopBar, type LinkStatus, type ResumeStatus } from './components/TopBar';
import { SensorFeedPanel, type FpsOption } from './components/SensorFeedPanel';
import { RadioDeckPanel } from './components/RadioDeckPanel';
import { CommsLogPanel } from './components/CommsLogPanel';
import { BrevityModal } from './components/BrevityModal';
import { buildMissionSummarySnapshot } from './utils/missionSummary';

interface ServerWsMessage {
  type:
    | 'ready'
    | 'audio'
    | 'inputTranscript'
    | 'outputTranscript'
    | 'turnComplete'
    | 'interrupted'
    | 'resumptionUpdate'
    | 'goAway'
    | 'error'
    | 'closed';
  data?: string;
  text?: string;
  message?: string;
  model?: string;
  wingmanCallsign?: string;
  voiceName?: string;
  resumed?: boolean;
  vadMode?: 'manual' | 'auto';
  handle?: string | null;
  resumable?: boolean;
  timeLeft?: string | null;
  code?: number;
  reason?: string;
}

const INITIAL_DSP: DspSettings = {
  grit: 0.45,
  staticLevel: 0.18,
  volume: 0.9,
  squelchClicks: true,
};

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [theme, setTheme] = useState<'green' | 'amber'>('green');
  const [scanlines, setScanlines] = useState(true);
  const [presetId, setPresetId] = useState<PresetId>('rio');
  const [voiceName, setVoiceName] = useState<VoiceId>(() => getPresetById('rio').voiceName);
  const [leadCallsign, setLeadCallsign] = useState(DEFAULT_LEAD_CALLSIGN);

  const [wsState, setWsState] = useState<'OFFLINE' | 'CONNECTING' | 'READY'>('OFFLINE');
  const [resumeStatus, setResumeStatus] = useState<ResumeStatus>('IDLE');
  const [activeModel, setActiveModel] = useState('gemini-4-live');
  const [sessionId, setSessionId] = useState<string>(() => generateSessionId());
  const [sessionStartedAt, setSessionStartedAt] = useState<string>(() => new Date().toISOString());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [isPttHeld, setIsPttHeld] = useState(false);
  const [hotMic, setHotMic] = useState(false);
  const [hotMicGateOpen, setHotMicGateOpen] = useState(false);
  const [noiseGateThreshold, setNoiseGateThreshold] = useState(0.025);
  const [isRxPlaying, setIsRxPlaying] = useState(false);
  const [isTestingSquelch, setIsTestingSquelch] = useState(false);

  const [fps, setFps] = useState<FpsOption>(1);
  const [mediaResolution, setMediaResolution] = useState<MediaResolutionOption>('medium');
  const [crop, setCrop] = useState<NormalizedCropRect | null>(null);
  const [proactiveThreatCallouts, setProactiveThreatCallouts] = useState(true);
  const [dspSettings, setDspSettings] = useState<DspSettings>(INITIAL_DSP);
  const [brevityOpen, setBrevityOpen] = useState(false);

  const [txAnalyser, setTxAnalyser] = useState<AnalyserNode | null>(null);
  const [rxAnalyser, setRxAnalyser] = useState<AnalyserNode | null>(null);
  const [manualObjectiveOverrides, setManualObjectiveOverrides] = useState<Record<string, boolean>>({});
  const [customObjectives, setCustomObjectives] = useState<
    Array<{ id: string; label: string; completed: boolean }>
  >([]);

  const [logEntries, setLogEntries] = useState<CommsLogEntry[]>(() => {
    const now = new Date();
    return [
      {
        id: makeId(),
        timestamp: formatClockTimestamp(now),
        isoTime: now.toISOString(),
        direction: 'SYS',
        callsign: 'KNEEBOARD',
        source: 'system',
        text: 'UHF transceiver standby on 305.400 MHz. Connect Radio for gemini-4-live link (compression + auto-resume armed), or run Test Radio Check.',
        kind: 'status',
      },
    ];
  });

  const preset = useMemo(() => getPresetById(presetId), [presetId]);

  const wsRef = useRef<WebSocket | null>(null);
  const rxPlayerRef = useRef<UhfRxPlayer | null>(null);
  const txMicRef = useRef<TxMicEngine | null>(null);
  const presetRef = useRef(preset);
  const voiceRef = useRef(voiceName);
  const leadCallsignRef = useRef(leadCallsign);
  const wsStateRef = useRef(wsState);
  const hotMicRef = useRef(hotMic);
  const mediaResRef = useRef(mediaResolution);
  const proactiveRef = useRef(proactiveThreatCallouts);
  const resumptionHandleRef = useRef<string | null>(null);
  const intentionalDisconnectRef = useRef(false);
  const autoResumeTimerRef = useRef<number | null>(null);
  const activeRxEntryIdRef = useRef<string | null>(null);
  const activeTxEntryIdRef = useRef<string | null>(null);

  useEffect(() => {
    presetRef.current = preset;
  }, [preset]);

  useEffect(() => {
    voiceRef.current = voiceName;
  }, [voiceName]);

  useEffect(() => {
    leadCallsignRef.current = leadCallsign;
  }, [leadCallsign]);

  useEffect(() => {
    wsStateRef.current = wsState;
  }, [wsState]);

  useEffect(() => {
    hotMicRef.current = hotMic;
  }, [hotMic]);

  useEffect(() => {
    mediaResRef.current = mediaResolution;
  }, [mediaResolution]);

  useEffect(() => {
    proactiveRef.current = proactiveThreatCallouts;
  }, [proactiveThreatCallouts]);

  // Live sortie elapsed timer
  useEffect(() => {
    if (wsState !== 'READY') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [wsState]);

  const appendLog = useCallback(
    (
      direction: CommsDirection,
      callsign: string,
      text: string,
      kind: CommsLogEntry['kind'] = 'voice',
      source?: TranscriptSource
    ) => {
      const now = new Date();
      const entry: CommsLogEntry = {
        id: makeId(),
        timestamp: formatClockTimestamp(now),
        isoTime: now.toISOString(),
        direction,
        callsign,
        text,
        source,
        kind,
      };
      setLogEntries((prev) => [...prev, entry]);
      return entry.id;
    },
    []
  );

  const appendOrMergeTranscript = useCallback(
    (direction: 'TX' | 'RX', callsign: string, delta: string) => {
      const cleaned = delta;
      if (!cleaned.trim()) return;
      const ref = direction === 'RX' ? activeRxEntryIdRef : activeTxEntryIdRef;
      const existingId = ref.current;

      if (!existingId) {
        const now = new Date();
        const id = makeId();
        ref.current = id;
        setLogEntries((prev) => [
          ...prev,
          {
            id,
            timestamp: formatClockTimestamp(now),
            isoTime: now.toISOString(),
            direction,
            callsign,
            source: direction === 'RX' ? 'live_api' : 'voice',
            text: cleaned.trimStart(),
            kind: 'voice',
          },
        ]);
      } else {
        setLogEntries((prev) =>
          prev.map((item) => {
            if (item.id !== existingId) return item;
            const sep =
              item.text.length > 0 &&
              !item.text.endsWith(' ') &&
              !cleaned.startsWith(' ') &&
              !/^[.,!?;:'"]/.test(cleaned)
                ? ' '
                : '';
            return { ...item, text: `${item.text}${sep}${cleaned}` };
          })
        );
      }
    },
    []
  );

  // Initialize RxPlayer and TxMicEngine once
  useEffect(() => {
    const player = new UhfRxPlayer(INITIAL_DSP, (active) => {
      setIsRxPlaying(active);
    });
    rxPlayerRef.current = player;

    const mic = new TxMicEngine({
      onPcmChunk: (base64Pcm16k) => {
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN && wsStateRef.current === 'READY') {
          ws.send(JSON.stringify({ type: 'audio', data: base64Pcm16k }));
        }
      },
      onHotMicGateChange: (open) => {
        setHotMicGateOpen(open);
        if (open) {
          rxPlayerRef.current?.interrupt(true);
        }
      },
    });
    txMicRef.current = mic;

    return () => {
      if (autoResumeTimerRef.current !== null) {
        window.clearTimeout(autoResumeTimerRef.current);
      }
      intentionalDisconnectRef.current = true;
      mic.stop();
      player.dispose();
      wsRef.current?.close();
    };
  }, []);

  // Keep DSP settings synced
  useEffect(() => {
    rxPlayerRef.current?.updateSettings(dspSettings);
  }, [dspSettings]);

  // Keep Hot Mic state synced
  useEffect(() => {
    txMicRef.current?.setHotMic(hotMic, noiseGateThreshold);
  }, [hotMic, noiseGateThreshold]);

  const disconnectRadio = useCallback(
    (silent = false, preserveResumption = false) => {
      if (autoResumeTimerRef.current !== null) {
        window.clearTimeout(autoResumeTimerRef.current);
        autoResumeTimerRef.current = null;
      }
      if (!preserveResumption) {
        intentionalDisconnectRef.current = true;
        resumptionHandleRef.current = null;
        setResumeStatus('IDLE');
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      txMicRef.current?.setPttActive(false);
      if (!preserveResumption) {
        txMicRef.current?.stop();
        setTxAnalyser(null);
      }
      rxPlayerRef.current?.interrupt(false);
      setIsPttHeld(false);
      setHotMicGateOpen(false);
      setWsState('OFFLINE');
      activeRxEntryIdRef.current = null;
      activeTxEntryIdRef.current = null;
      if (!silent) {
        appendLog('SYS', 'KNEEBOARD', 'Radio link disconnected.', 'status', 'system');
      }
    },
    [appendLog]
  );

  const connectRadio = useCallback(
    async (opts?: {
      presetId?: PresetId;
      leadCallsign?: string;
      voiceName?: VoiceId;
      mediaResolution?: MediaResolutionOption;
      hotMic?: boolean;
      proactiveVideo?: boolean;
      resumeHandle?: string | null;
    }) => {
      const isResuming = Boolean(opts?.resumeHandle);
      disconnectRadio(true, isResuming);
      intentionalDisconnectRef.current = false;
      setWsState('CONNECTING');
      setResumeStatus(isResuming ? 'RESUMING' : 'IDLE');

      if (!isResuming) {
        setSessionId(generateSessionId());
        setSessionStartedAt(new Date().toISOString());
        setElapsedSeconds(0);
      }

      const activePreset = getPresetById(opts?.presetId ?? presetRef.current.id);
      const safeCallsign = sanitizeCallsign(opts?.leadCallsign ?? leadCallsignRef.current);
      const chosenVoice = opts?.voiceName ?? voiceRef.current;
      const chosenRes = opts?.mediaResolution ?? mediaResRef.current;
      const chosenHotMic = opts?.hotMic ?? hotMicRef.current;
      const chosenProactive = opts?.proactiveVideo ?? proactiveRef.current;

      // Initialize RX AudioContext on user gesture
      const rxChain = rxPlayerRef.current?.ensureInitialized();
      if (rxChain) {
        setRxAnalyser(rxChain.analyser);
      }

      // Attempt mic initialization (non-fatal if user has no mic — quick chips & text still work)
      if (!txMicRef.current?.isRunning()) {
        try {
          await txMicRef.current?.start();
          setTxAnalyser(txMicRef.current?.getAnalyser() ?? null);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Microphone unavailable';
          appendLog(
            'SYS',
            'KNEEBOARD',
            `Mic standby (${msg}). Quick context chips and text TX remain active.`,
            'status',
            'system'
          );
        }
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            presetId: activePreset.id,
            leadCallsign: safeCallsign,
            voiceName: chosenVoice,
            mediaResolution: chosenRes,
            hotMic: chosenHotMic,
            proactiveVideo: chosenProactive,
            resumptionHandle: opts?.resumeHandle ?? undefined,
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: ServerWsMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerWsMessage;
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          setWsState('READY');
          if (msg.model) setActiveModel(msg.model);
          setResumeStatus(resumptionHandleRef.current ? 'ARMED' : 'IDLE');
          appendLog(
            'SYS',
            'KNEEBOARD',
            msg.resumed
              ? `Session resumed seamlessly with ${activePreset.callsign} on ${activePreset.frequency}.`
              : `Live link established (${msg.model ?? 'gemini-4-live'}) with ${activePreset.callsign} on ${activePreset.frequency} · Voice ${chosenVoice} · ${
                  chosenHotMic ? 'Auto VAD' : 'Manual PTT'
                }.`,
            'status',
            'system'
          );
        } else if (msg.type === 'resumptionUpdate') {
          if (msg.handle) {
            resumptionHandleRef.current = msg.handle;
            setResumeStatus('ARMED');
          }
        } else if (msg.type === 'goAway') {
          if (!intentionalDisconnectRef.current && resumptionHandleRef.current) {
            setResumeStatus('RESUMING');
            appendLog(
              'SYS',
              'KNEEBOARD',
              `Cycling Live socket automatically (${msg.timeLeft ?? 'limit reached'}) via session resumption...`,
              'status',
              'system'
            );
            const handle = resumptionHandleRef.current;
            autoResumeTimerRef.current = window.setTimeout(() => {
              void connectRadio({ resumeHandle: handle });
            }, 350);
          }
        } else if (msg.type === 'audio' && msg.data) {
          rxPlayerRef.current?.enqueuePcm24k(msg.data);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          activeRxEntryIdRef.current = null;
          appendOrMergeTranscript('TX', sanitizeCallsign(leadCallsignRef.current), msg.text);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          activeTxEntryIdRef.current = null;
          appendOrMergeTranscript('RX', presetRef.current.callsign, msg.text);
        } else if (msg.type === 'turnComplete') {
          activeRxEntryIdRef.current = null;
          activeTxEntryIdRef.current = null;
        } else if (msg.type === 'interrupted') {
          // Flush local PCM playback queue immediately with crisp end-squelch click
          rxPlayerRef.current?.interrupt(true);
          activeRxEntryIdRef.current = null;
        } else if (msg.type === 'error') {
          appendLog('SYS', 'RADIO ERR', msg.message ?? 'Live API error.', 'error', 'system');
          if (wsStateRef.current === 'CONNECTING') {
            setWsState('OFFLINE');
          }
        } else if (msg.type === 'closed') {
          if (!intentionalDisconnectRef.current && resumptionHandleRef.current) {
            setResumeStatus('RESUMING');
            const handle = resumptionHandleRef.current;
            autoResumeTimerRef.current = window.setTimeout(() => {
              void connectRadio({ resumeHandle: handle });
            }, 600);
          } else {
            setWsState('OFFLINE');
            appendLog('SYS', 'KNEEBOARD', 'Gemini Live session closed.', 'status', 'system');
          }
        }
      };

      ws.onerror = () => {
        appendLog('SYS', 'RADIO ERR', 'WebSocket link fault on /ws/live.', 'error', 'system');
        setWsState('OFFLINE');
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
          if (!intentionalDisconnectRef.current && resumptionHandleRef.current) {
            setResumeStatus('RESUMING');
            const handle = resumptionHandleRef.current;
            autoResumeTimerRef.current = window.setTimeout(() => {
              void connectRadio({ resumeHandle: handle });
            }, 800);
          } else {
            setWsState('OFFLINE');
          }
        }
      };
    },
    [appendLog, appendOrMergeTranscript, disconnectRadio]
  );

  const handleToggleConnect = useCallback(() => {
    if (wsState === 'READY' || wsState === 'CONNECTING') {
      disconnectRadio();
    } else {
      void connectRadio();
    }
  }, [connectRadio, disconnectRadio, wsState]);

  const handlePresetChange = useCallback(
    (newPresetId: PresetId) => {
      const next = getPresetById(newPresetId);
      setPresetId(newPresetId);
      setVoiceName(next.voiceName);
      appendLog(
        'SYS',
        'KNEEBOARD',
        `Tuned ${next.frequency} · Role switched to ${next.callsign} (${next.name}, Voice: ${next.voiceName}).`,
        'status',
        'system'
      );
      if (wsStateRef.current === 'READY') {
        void connectRadio({ presetId: newPresetId, voiceName: next.voiceName });
      }
    },
    [appendLog, connectRadio]
  );

  const handleVoiceChange = useCallback(
    (newVoice: VoiceId) => {
      setVoiceName(newVoice);
      if (wsStateRef.current === 'READY') {
        void connectRadio({ voiceName: newVoice });
      }
    },
    [connectRadio]
  );

  const handleMediaResolutionChange = useCallback(
    (newRes: MediaResolutionOption) => {
      setMediaResolution(newRes);
      appendLog(
        'SYS',
        'SENSOR',
        `Media resolution set to ${newRes.toUpperCase()}${
          wsStateRef.current === 'READY' ? ' — re-syncing session.' : '.'
        }`,
        'status',
        'system'
      );
      if (wsStateRef.current === 'READY') {
        void connectRadio({ mediaResolution: newRes });
      }
    },
    [appendLog, connectRadio]
  );

  const handleToggleHotMic = useCallback(() => {
    setHotMic((prev) => {
      const next = !prev;
      appendLog(
        'SYS',
        'KNEEBOARD',
        next
          ? 'Hot Mic armed (Auto VAD: 650 ms silence, 200 ms prefix padding). Headphones required.'
          : 'Manual PTT active (instant activityStart / activityEnd signaling).',
        'status',
        'system'
      );
      if (wsStateRef.current === 'READY') {
        void connectRadio({ hotMic: next });
      }
      return next;
    });
  }, [appendLog, connectRadio]);

  const handleCallsignCommit = useCallback(() => {
    const clean = sanitizeCallsign(leadCallsign);
    setLeadCallsign(clean);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && wsStateRef.current === 'READY') {
      wsRef.current.send(
        JSON.stringify({
          type: 'update_context',
          presetId: presetRef.current.id,
          leadCallsign: clean,
        })
      );
      appendLog('SYS', 'KNEEBOARD', `Flight lead callsign updated to ${clean}.`, 'status', 'system');
    }
  }, [appendLog, leadCallsign]);

  const handlePttStart = useCallback(() => {
    if (isPttHeld) return;
    setIsPttHeld(true);
    rxPlayerRef.current?.interrupt(true);
    txMicRef.current?.setPttActive(true);
    activeTxEntryIdRef.current = null;
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && wsStateRef.current === 'READY' && !hotMicRef.current) {
      ws.send(JSON.stringify({ type: 'activityStart' }));
    }
  }, [isPttHeld]);

  const handlePttEnd = useCallback(() => {
    if (!isPttHeld) return;
    setIsPttHeld(false);
    txMicRef.current?.setPttActive(false);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && wsStateRef.current === 'READY') {
      ws.send(JSON.stringify({ type: 'activityEnd' }));
    }
  }, [isPttHeld]);

  // Global Spacebar Hold-to-Talk listener (strictly ignores inputs, textareas, selects, buttons)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      if (brevityOpen) return;
      if (!shouldTriggerSpacePtt(e.target as HTMLElement | null)) return;
      e.preventDefault();
      handlePttStart();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (isPttHeld) {
        e.preventDefault();
        handlePttEnd();
      }
    };

    const onBlur = () => {
      if (isPttHeld) {
        handlePttEnd();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [brevityOpen, handlePttEnd, handlePttStart, isPttHeld]);

  const handleFrameCaptured = useCallback((base64Jpeg: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && wsStateRef.current === 'READY') {
      ws.send(JSON.stringify({ type: 'video', data: base64Jpeg }));
    }
  }, []);

  const handleTriggerChip = useCallback(
    (chip: QuickChip) => {
      const callsign = sanitizeCallsign(leadCallsignRef.current);
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || wsStateRef.current !== 'READY') {
        appendLog(
          'SYS',
          'KNEEBOARD',
          `Connect Radio before transmitting "${chip.label}".`,
          'status',
          'system'
        );
        return;
      }
      rxPlayerRef.current?.interrupt(true);
      activeRxEntryIdRef.current = null;
      appendLog('TX', callsign, `[${chip.label}] ${chip.prompt}`, 'chip', 'quick_chip');
      wsRef.current.send(
        JSON.stringify({
          type: 'text',
          text: `${callsign} on ${presetRef.current.frequency}: ${chip.label}. ${chip.prompt}`,
        })
      );
    },
    [appendLog]
  );

  const handleSendManualText = useCallback(
    (text: string) => {
      const callsign = sanitizeCallsign(leadCallsignRef.current);
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || wsStateRef.current !== 'READY') {
        appendLog(
          'SYS',
          'KNEEBOARD',
          'Connect Radio to transmit messages to your wingman.',
          'status',
          'system'
        );
        return;
      }
      rxPlayerRef.current?.interrupt(true);
      activeRxEntryIdRef.current = null;
      appendLog('TX', callsign, text, 'voice', 'text');
      wsRef.current.send(JSON.stringify({ type: 'text', text: `${callsign}: ${text}` }));
    },
    [appendLog]
  );

  const handleTestRadioCheck = useCallback(async () => {
    if (isTestingSquelch) return;
    setIsTestingSquelch(true);
    try {
      const chain = rxPlayerRef.current?.ensureInitialized();
      if (chain) {
        setRxAnalyser(chain.analyser);
      }
      appendLog(
        'SYS',
        'DSP TEST',
        `Local UHF Radio Check — Grit ${Math.round(dspSettings.grit * 100)}% · Static ${Math.round(
          dspSettings.staticLevel * 100
        )}% · Squelch ${dspSettings.squelchClicks ? 'ON' : 'OFF'}.`,
        'test',
        'dsp_test'
      );
      await rxPlayerRef.current?.playRadioCheckTest();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Web Audio context error';
      appendLog('SYS', 'DSP ERR', msg, 'error', 'system');
    } finally {
      setIsTestingSquelch(false);
    }
  }, [appendLog, dspSettings.grit, dspSettings.squelchClicks, dspSettings.staticLevel, isTestingSquelch]);

  const handleExportLog = useCallback(() => {
    const now = new Date();
    const payload = buildMissionLogExport(logEntries, {
      sessionId,
      model: activeModel,
      startedAt: sessionStartedAt,
      leadCallsign: sanitizeCallsign(leadCallsign),
      activePreset: preset.exportKey,
      frequencyMHz: preset.frequencyMHz,
      frameRateFps: fps,
      mediaResolution,
      cropRegion: crop,
    });

    const filename = formatExportFilename(now);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    appendLog('SYS', 'KNEEBOARD', `Exported mission log (${filename}).`, 'status', 'system');
  }, [
    activeModel,
    appendLog,
    crop,
    fps,
    leadCallsign,
    logEntries,
    mediaResolution,
    preset.exportKey,
    preset.frequencyMHz,
    sessionId,
    sessionStartedAt,
  ]);

  const handleClearLog = useCallback(() => {
    setLogEntries([]);
    activeRxEntryIdRef.current = null;
    activeTxEntryIdRef.current = null;
  }, []);

  const handleToggleObjective = useCallback((id: string, nextCompleted: boolean) => {
    setCustomObjectives((prev) =>
      prev.some((o) => o.id === id)
        ? prev.map((o) => (o.id === id ? { ...o, completed: nextCompleted } : o))
        : prev
    );
    setManualObjectiveOverrides((prev) => ({ ...prev, [id]: nextCompleted }));
  }, []);

  const handleAddCustomObjective = useCallback((label: string) => {
    setCustomObjectives((prev) => [...prev, { id: `custom-${makeId()}`, label, completed: false }]);
  }, []);

  const handleRemoveCustomObjective = useCallback((id: string) => {
    setCustomObjectives((prev) => prev.filter((o) => o.id !== id));
    setManualObjectiveOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const missionSummary = useMemo(
    () =>
      buildMissionSummarySnapshot(
        presetId,
        logEntries,
        elapsedSeconds * 1000,
        manualObjectiveOverrides,
        customObjectives
      ),
    [customObjectives, elapsedSeconds, logEntries, manualObjectiveOverrides, presetId]
  );

  const sessionStartedLabel = useMemo(
    () => formatClockTimestamp(new Date(sessionStartedAt)),
    [sessionStartedAt]
  );

  const linkStatus: LinkStatus =
    wsState === 'OFFLINE'
      ? isTestingSquelch
        ? 'RX'
        : isPttHeld
          ? 'TX'
          : 'OFFLINE'
      : wsState === 'CONNECTING'
        ? 'CONNECTING'
        : isPttHeld || hotMicGateOpen
          ? 'TX'
          : isRxPlaying
            ? 'RX'
            : 'STANDBY';

  return (
    <div
      data-theme={theme}
      data-status={linkStatus}
      className="relative min-h-screen lg:h-screen flex flex-col overflow-x-hidden lg:overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <TopBar
        status={linkStatus}
        isConnected={wsState === 'READY'}
        isConnecting={wsState === 'CONNECTING'}
        elapsedTime={formatElapsedTime(elapsedSeconds)}
        resumeStatus={resumeStatus}
        preset={preset}
        leadCallsign={leadCallsign}
        theme={theme}
        scanlines={scanlines}
        onCallsignChange={setLeadCallsign}
        onCallsignCommit={handleCallsignCommit}
        onPresetChange={handlePresetChange}
        onToggleConnect={handleToggleConnect}
        onThemeChange={setTheme}
        onToggleScanlines={() => setScanlines((v) => !v)}
        onOpenBrevity={() => setBrevityOpen(true)}
      />

      {/* 3-Column Responsive Cockpit Kneeboard Grid */}
      <main className="flex-1 min-h-0 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-4 flex flex-col min-h-0">
          <SensorFeedPanel
            fps={fps}
            onFpsChange={setFps}
            mediaResolution={mediaResolution}
            onMediaResolutionChange={handleMediaResolutionChange}
            crop={crop}
            onCropChange={setCrop}
            isLiveConnected={wsState === 'READY'}
            theme={theme}
            preset={preset}
            onFrameCaptured={handleFrameCaptured}
            onSystemMessage={(msg, kind) => appendLog('SYS', 'SENSOR', msg, kind ?? 'status', 'system')}
          />
        </div>

        <div className="lg:col-span-4 flex flex-col min-h-0">
          <RadioDeckPanel
            leadCallsign={sanitizeCallsign(leadCallsign)}
            wingmanCallsign={preset.callsign}
            voiceName={voiceName}
            isConnected={wsState === 'READY'}
            isTxActive={isPttHeld}
            isRxActive={isRxPlaying}
            hotMic={hotMic}
            hotMicGateOpen={hotMicGateOpen}
            noiseGateThreshold={noiseGateThreshold}
            proactiveThreatCallouts={proactiveThreatCallouts}
            dspSettings={dspSettings}
            txAnalyser={txAnalyser}
            rxAnalyser={rxAnalyser}
            theme={theme}
            isTestingSquelch={isTestingSquelch}
            onVoiceChange={handleVoiceChange}
            onPttStart={handlePttStart}
            onPttEnd={handlePttEnd}
            onToggleHotMic={handleToggleHotMic}
            onNoiseGateChange={setNoiseGateThreshold}
            onToggleProactive={() => {
              setProactiveThreatCallouts((v) => {
                const next = !v;
                appendLog(
                  'SYS',
                  'KNEEBOARD',
                  `Proactive video/audio threats ${next ? 'enabled' : 'disabled'}${
                    wsStateRef.current === 'READY' ? ' — re-syncing session.' : '.'
                  }`,
                  'status',
                  'system'
                );
                if (wsStateRef.current === 'READY') {
                  void connectRadio({ proactiveVideo: next });
                }
                return next;
              });
            }}
            onDspChange={(partial) => setDspSettings((prev) => ({ ...prev, ...partial }))}
            onTestRadioCheck={() => void handleTestRadioCheck()}
          />
        </div>

        <div className="lg:col-span-4 flex flex-col min-h-0">
          <CommsLogPanel
            entries={logEntries}
            presetId={presetId}
            presetName={preset.name}
            isConnected={wsState === 'READY'}
            sessionStartedLabel={sessionStartedLabel}
            summary={missionSummary}
            onTriggerChip={handleTriggerChip}
            onSendManualText={handleSendManualText}
            onToggleObjective={handleToggleObjective}
            onAddCustomObjective={handleAddCustomObjective}
            onRemoveCustomObjective={handleRemoveCustomObjective}
            onExportLog={handleExportLog}
            onClearLog={handleClearLog}
          />
        </div>
      </main>

      <BrevityModal
        open={brevityOpen}
        preset={preset}
        voiceName={voiceName}
        onClose={() => setBrevityOpen(false)}
      />

      {/* Subtle Toggleable CRT Scanline Overlay */}
      {scanlines && (
        <div
          aria-hidden="true"
          data-testid="crt-scanlines"
          className="crt-scanlines fixed inset-0 z-40 pointer-events-none"
        />
      )}
    </div>
  );
}
