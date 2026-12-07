import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_LEAD_CALLSIGN,
  sanitizeCallsign,
  type QuickChip,
} from './data/presets';
import { UhfRxPlayer, type DspSettings } from './audio/radioDsp';
import { TxMicEngine } from './audio/txMicEngine';
import type { NormalizedCropRect } from './utils/frameMath';
import {
  buildMissionLogExport,
  formatClockTimestamp,
  formatExportFilename,
  shouldTriggerSpacePtt,
  type CommsDirection,
  type CommsLogEntry,
} from './utils/missionLog';
import { TopBar, type LinkStatus } from './components/TopBar';
import { SensorFeedPanel, type FpsOption } from './components/SensorFeedPanel';
import { RadioDeckPanel } from './components/RadioDeckPanel';
import { CommsLogPanel } from './components/CommsLogPanel';
import { BrevityModal } from './components/BrevityModal';
import { StationConsole } from './components/StationConsole';
import { DEFAULT_STATION, getStation, getStationPreset, normalizeStation, type StationContext } from './data/playerStations';

interface ServerWsMessage {
  type: 'ready' | 'audio' | 'inputTranscript' | 'outputTranscript' | 'turnComplete' | 'interrupted' | 'error' | 'closed' | 'frame_ack' | 'scene_requested';
  automatic?: boolean;
  data?: string;
  text?: string;
  message?: string;
  wingmanCallsign?: string;
  voiceName?: string;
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
  const [stationContext, setStationContext] = useState<StationContext>(DEFAULT_STATION);
  const [leadCallsign, setLeadCallsign] = useState(DEFAULT_LEAD_CALLSIGN);

  const [wsState, setWsState] = useState<'OFFLINE' | 'CONNECTING' | 'READY'>('OFFLINE');
  const [isPttHeld, setIsPttHeld] = useState(false);
  const [hotMic, setHotMic] = useState(false);
  const [hotMicGateOpen, setHotMicGateOpen] = useState(false);
  const [noiseGateThreshold, setNoiseGateThreshold] = useState(0.025);
  const [isRxPlaying, setIsRxPlaying] = useState(false);
  const [isTestingSquelch, setIsTestingSquelch] = useState(false);

  const [fps, setFps] = useState<FpsOption>(1);
  const [crop, setCrop] = useState<NormalizedCropRect | null>(null);
  const [proactiveThreatCallouts, setProactiveThreatCallouts] = useState(true);
  const [freshFrame, setFreshFrame] = useState(false);
  const feedActiveRef = useRef(false);
  const lastFrameAckRef = useRef(0);
  const watchModeRef = useRef(proactiveThreatCallouts);
  const [dspSettings, setDspSettings] = useState<DspSettings>(INITIAL_DSP);
  const [brevityOpen, setBrevityOpen] = useState(false);

  const [txAnalyser, setTxAnalyser] = useState<AnalyserNode | null>(null);
  const [rxAnalyser, setRxAnalyser] = useState<AnalyserNode | null>(null);

  const [logEntries, setLogEntries] = useState<CommsLogEntry[]>(() => {
    const now = new Date();
    return [
      {
        id: makeId(),
        timestamp: formatClockTimestamp(now),
        isoTime: now.toISOString(),
        direction: 'SYS',
        callsign: 'KNEEBOARD',
        text: 'Choose YOUR ROLE, connect radio, and share your game window to enable contextual simulator reports.',
        kind: 'status',
      },
    ];
  });

  const station = useMemo(() => getStation(stationContext.stationId), [stationContext.stationId]);
  const preset = useMemo(() => getStationPreset(stationContext), [stationContext]);

  const wsRef = useRef<WebSocket | null>(null);
  const rxPlayerRef = useRef<UhfRxPlayer | null>(null);
  const txMicRef = useRef<TxMicEngine | null>(null);
  const presetRef = useRef(preset);
  const stationRef = useRef(stationContext);
  const connectionEpoch = useRef(0);
  const leadCallsignRef = useRef(leadCallsign);
  const connectedCallsignRef = useRef('');
  const wsStateRef = useRef(wsState);
  const activeRxEntryIdRef = useRef<string | null>(null);
  const activeTxEntryIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setFreshFrame(feedActiveRef.current && Date.now() - lastFrameAckRef.current < 5000 && lastFrameAckRef.current > 0), 500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    watchModeRef.current = proactiveThreatCallouts;
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN && wsStateRef.current === 'READY') ws.send(JSON.stringify({type:'watch_mode',enabled:proactiveThreatCallouts}));
  }, [proactiveThreatCallouts]);

  useEffect(() => {
    presetRef.current = preset;
    stationRef.current = stationContext;
  }, [preset, stationContext]);

  useEffect(() => {
    leadCallsignRef.current = leadCallsign;
  }, [leadCallsign]);

  useEffect(() => {
    wsStateRef.current = wsState;
  }, [wsState]);

  const appendLog = useCallback(
    (
      direction: CommsDirection,
      callsign: string,
      text: string,
      kind: CommsLogEntry['kind'] = 'voice'
    ) => {
      const now = new Date();
      const entry: CommsLogEntry = {
        id: makeId(),
        timestamp: formatClockTimestamp(now),
        isoTime: now.toISOString(),
        direction,
        callsign,
        text,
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

  // Initialize RxPlayer once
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
          rxPlayerRef.current?.interrupt();
        }
      },
    });
    txMicRef.current = mic;

    return () => {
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
    (silent = false) => {
      connectionEpoch.current += 1;
      lastFrameAckRef.current = 0;
      setFreshFrame(false);
      wsStateRef.current = 'OFFLINE';
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      txMicRef.current?.setPttActive(false);
      txMicRef.current?.stop();
      setTxAnalyser(null);
      rxPlayerRef.current?.interrupt();
      setIsPttHeld(false);
      setHotMicGateOpen(false);
      setWsState('OFFLINE');
      activeRxEntryIdRef.current = null;
      activeTxEntryIdRef.current = null;
      if (!silent) {
        appendLog('SYS', 'KNEEBOARD', 'Radio link disconnected.', 'status');
      }
    },
    [appendLog]
  );

  const connectRadio = useCallback(
    async (targetStation?: StationContext, targetCallsign?: string) => {
      disconnectRadio(true);
      const epoch = connectionEpoch.current;
      wsStateRef.current = 'CONNECTING';
      setWsState('CONNECTING');

      const activeContext = normalizeStation(targetStation ?? stationRef.current);
      const activePreset = getStationPreset(activeContext);
      const safeCallsign = sanitizeCallsign(targetCallsign ?? leadCallsignRef.current);
      connectedCallsignRef.current = safeCallsign;

      // Initialize RX AudioContext on user gesture
      const rxChain = rxPlayerRef.current?.ensureInitialized();
      if (rxChain) {
        setRxAnalyser(rxChain.analyser);
      }

      // Attempt mic initialization (non-fatal if user has no mic — quick chips & text still work)
      try {
        await txMicRef.current?.start();
        setTxAnalyser(txMicRef.current?.getAnalyser() ?? null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Microphone unavailable';
        appendLog(
          'SYS',
          'KNEEBOARD',
          `Mic standby (${msg}). Quick context chips and text TX remain active.`,
          'status'
        );
      }

      if (connectionEpoch.current !== epoch) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            presetId: activePreset.id,
            stationContext: activeContext,
            leadCallsign: safeCallsign,
            proactiveVideo: watchModeRef.current,
          })
        );
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws || connectionEpoch.current !== epoch) return;
        let msg: ServerWsMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerWsMessage;
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          wsStateRef.current = 'READY';
          setWsState('READY');
          ws.send(JSON.stringify({ type:'watch_mode', enabled:watchModeRef.current }));
          appendLog(
            'SYS',
            'KNEEBOARD',
            `Live simulator link established · ${getStation(activeContext.stationId).name} · ${activePreset.frequency}.`,
            'status'
          );
        } else if (msg.type === 'frame_ack') {
          if (feedActiveRef.current) { lastFrameAckRef.current = Date.now(); setFreshFrame(true); }
        } else if (msg.type === 'scene_requested') {
          appendLog('SYS', 'SCENE WATCH', msg.automatic ? 'Automatic simulator status requested.' : 'Current simulator status requested.', 'status');
        } else if (msg.type === 'audio' && msg.data) {
          rxPlayerRef.current?.enqueuePcm24k(msg.data);
        } else if (msg.type === 'inputTranscript' && msg.text) {
          activeRxEntryIdRef.current = null;
          appendOrMergeTranscript('TX', sanitizeCallsign(leadCallsignRef.current), msg.text);
        } else if (msg.type === 'outputTranscript' && msg.text) {
          activeTxEntryIdRef.current = null;
          appendOrMergeTranscript('RX', activePreset.callsign, msg.text);
        } else if (msg.type === 'turnComplete') {
          activeRxEntryIdRef.current = null;
          activeTxEntryIdRef.current = null;
        } else if (msg.type === 'interrupted') {
          rxPlayerRef.current?.interrupt();
          activeRxEntryIdRef.current = null;
        } else if (msg.type === 'error') {
          appendLog('SYS', 'RADIO ERR', msg.message ?? 'Live API error.', 'error');
          if (wsStateRef.current === 'CONNECTING') disconnectRadio(true);
        } else if (msg.type === 'closed') {
          disconnectRadio(true);
          appendLog('SYS', 'KNEEBOARD', 'Gemini Live session closed.', 'status');
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        appendLog('SYS', 'RADIO ERR', 'WebSocket link fault on /ws/live. Check deployment and API configuration.', 'error');
        disconnectRadio(true);
      };

      ws.onclose = (event) => {
        if (wsRef.current === ws) {
          appendLog('SYS', 'KNEEBOARD', `Radio link closed (${event.code}).`, 'status');
          disconnectRadio(true);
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

  const handleStationChange = useCallback((input: StationContext) => {
    const next = normalizeStation(input);
    const previous = stationRef.current;
    if (next.stationId === previous.stationId && next.channelId === previous.channelId && next.phaseId === previous.phaseId) return;
    const changedStation = next.stationId !== previous.stationId;
    const nextStation = getStation(next.stationId);
    const nextPreset = getStationPreset(next);
    const callsign = changedStation ? nextStation.callsign : sanitizeCallsign(leadCallsignRef.current);
    const wasActive = wsStateRef.current !== 'OFFLINE';
    stationRef.current = next;
    presetRef.current = nextPreset;
    leadCallsignRef.current = callsign;
    setStationContext(next);
    setLeadCallsign(callsign);
    if (changedStation) {
      setHotMic(false);
      setCrop(null);
    }
    appendLog('SYS', 'KNEEBOARD', `Station: ${nextStation.name} · ${nextPreset.channelLabel} · phase: ${next.phaseId}.`, 'status');
    if (wasActive) void connectRadio(next, callsign);
  }, [appendLog, connectRadio]);

  const handleCallsignCommit = useCallback(() => {
    const clean = sanitizeCallsign(leadCallsign);
    setLeadCallsign(clean);
    if (clean === leadCallsignRef.current && wsStateRef.current === 'OFFLINE') return;
    leadCallsignRef.current = clean;
    if (wsStateRef.current === 'READY' && clean !== connectedCallsignRef.current) {
      appendLog('SYS', 'KNEEBOARD', `Player callsign updated to ${clean}. Reconnecting radio.`, 'status');
      void connectRadio(stationRef.current, clean);
    }
  }, [appendLog, connectRadio, leadCallsign]);

  const handlePttStart = useCallback(() => {
    if (isPttHeld || wsStateRef.current !== 'READY') return;
    setIsPttHeld(true);
    rxPlayerRef.current?.interrupt();
    txMicRef.current?.setPttActive(true);
    activeTxEntryIdRef.current = null;
  }, [isPttHeld]);

  const handlePttEnd = useCallback(() => {
    setIsPttHeld(false);
    txMicRef.current?.setPttActive(false);
  }, []);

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

  const handleFeedActiveChange = useCallback((active: boolean) => {
    feedActiveRef.current = active;
    if (!active) {
      lastFrameAckRef.current = 0;
      setFreshFrame(false);
      const ws = wsRef.current;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({type:'feed_stop'}));
    }
  }, []);

  const handleSceneCheck = useCallback(() => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN && wsStateRef.current === 'READY' && feedActiveRef.current && lastFrameAckRef.current > 0 && Date.now() - lastFrameAckRef.current < 5000) {
      ws.send(JSON.stringify({type:'scene_check'}));
    }
  }, []);

  const handleFrameCaptured = useCallback((base64Jpeg: string) => {
    const ws = wsRef.current;
    if (feedActiveRef.current && ws && ws.readyState === WebSocket.OPEN && wsStateRef.current === 'READY' && ws.bufferedAmount < 512000) {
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
          'status'
        );
        return;
      }
      rxPlayerRef.current?.interrupt();
      activeRxEntryIdRef.current = null;
      appendLog('TX', callsign, `[${chip.label}] ${chip.prompt}`, 'chip');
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
        appendLog('SYS', 'KNEEBOARD', 'Connect Radio to transmit messages to your wingman.', 'status');
        return;
      }
      rxPlayerRef.current?.interrupt();
      activeRxEntryIdRef.current = null;
      appendLog('TX', callsign, text, 'voice');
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
        'test'
      );
      await rxPlayerRef.current?.playRadioCheckTest();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Web Audio context error';
      appendLog('SYS', 'DSP ERR', msg, 'error');
    } finally {
      setIsTestingSquelch(false);
    }
  }, [appendLog, dspSettings.grit, dspSettings.squelchClicks, dspSettings.staticLevel, isTestingSquelch]);

  const handleExportLog = useCallback(() => {
    const now = new Date();
    const payload = buildMissionLogExport(
      logEntries,
      {
        presetId: preset.id,
        stationContext,
        presetName: preset.name,
        wingmanCallsign: preset.callsign,
        leadCallsign: sanitizeCallsign(leadCallsign),
        frequency: preset.frequency,
        theme,
      },
      {
        fps,
        jpegQuality: 0.75,
        maxFrameWidth: 1024,
        cropRegion: crop,
        radioGrit: dspSettings.grit,
        staticFloor: dspSettings.staticLevel,
        rxVolume: dspSettings.volume,
        squelchClicks: dspSettings.squelchClicks,
        hotMic,
        proactiveThreatCallouts,
      },
      now
    );

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = formatExportFilename(now);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    appendLog('SYS', 'KNEEBOARD', `Exported mission log (${formatExportFilename(now)}).`, 'status');
  }, [
    appendLog,
    crop,
    dspSettings.grit,
    dspSettings.squelchClicks,
    dspSettings.staticLevel,
    dspSettings.volume,
    fps,
    hotMic,
    leadCallsign,
    logEntries,
    preset.callsign,
    preset.frequency,
    preset.id,
    preset.name,
    stationContext,
    proactiveThreatCallouts,
    theme,
  ]);

  const handleClearLog = useCallback(() => {
    setLogEntries([]);
    activeRxEntryIdRef.current = null;
    activeTxEntryIdRef.current = null;
  }, []);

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
      className="relative min-h-screen flex flex-col overflow-x-hidden"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <TopBar
        status={linkStatus}
        isConnected={wsState === 'READY'}
        isConnecting={wsState === 'CONNECTING'}
        preset={preset}
        leadCallsign={leadCallsign}
        theme={theme}
        scanlines={scanlines}
        onCallsignChange={setLeadCallsign}
        onCallsignCommit={handleCallsignCommit}
        onToggleConnect={handleToggleConnect}
        onThemeChange={setTheme}
        onToggleScanlines={() => setScanlines((v) => !v)}
        onOpenBrevity={() => setBrevityOpen(true)}
      />

      <StationConsole context={stationContext} connected={wsState === 'READY'} freshFrame={freshFrame} onSceneCheck={handleSceneCheck} onChange={handleStationChange} />

      {/* Role-based simulator workspace */}
      <main className="flex-1 min-h-0 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-4 flex flex-col min-h-0">
          <SensorFeedPanel
            fps={fps}
            onFpsChange={setFps}
            crop={crop}
            onCropChange={setCrop}
            isLiveConnected={wsState === 'READY'}
            theme={theme}
            preset={preset}
            onFrameCaptured={handleFrameCaptured}
            onFeedActiveChange={handleFeedActiveChange}
            onSystemMessage={(msg, kind) => appendLog('SYS', 'SENSOR', msg, kind ?? 'status')}
          />
        </div>

        <div className="lg:col-span-4 flex flex-col min-h-0">
          <RadioDeckPanel
            leadCallsign={sanitizeCallsign(leadCallsign)}
            wingmanCallsign={preset.callsign}
            stationLabel={station.panel}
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
            onPttStart={handlePttStart}
            onPttEnd={handlePttEnd}
            onToggleHotMic={() => setHotMic((v) => !v)}
            onNoiseGateChange={setNoiseGateThreshold}
            onToggleProactive={() => {
              setProactiveThreatCallouts((v) => {
                const next = !v;
                appendLog(
                  'SYS',
                  'KNEEBOARD',
                  `Scene Watch ${next ? 'enabled' : 'disabled'}.`,
                  'status'
                );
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
            quickChips={station.actions}
            isConnected={wsState === 'READY'}
            onTriggerChip={handleTriggerChip}
            onSendManualText={handleSendManualText}
            onExportLog={handleExportLog}
            onClearLog={handleClearLog}
          />
        </div>
      </main>

      <BrevityModal open={brevityOpen} preset={preset} onClose={() => setBrevityOpen(false)} />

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
