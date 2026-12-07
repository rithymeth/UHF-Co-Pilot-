import React from 'react';
import { Mic, MicOff, Volume2, Waves, AlertTriangle, ShieldAlert } from 'lucide-react';
import { WaveformScope } from './WaveformScope';
import type { DspSettings } from '../audio/radioDsp';
import { VOICE_OPTIONS, type VoiceId } from '../data/presets';

interface RadioDeckPanelProps {
  leadCallsign: string;
  wingmanCallsign: string;
  voiceName: VoiceId;
  isConnected: boolean;
  isTxActive: boolean;
  isRxActive: boolean;
  hotMic: boolean;
  hotMicGateOpen: boolean;
  noiseGateThreshold: number;
  proactiveThreatCallouts: boolean;
  dspSettings: DspSettings;
  txAnalyser: AnalyserNode | null;
  rxAnalyser: AnalyserNode | null;
  theme: 'green' | 'amber';
  isTestingSquelch: boolean;
  onVoiceChange: (voice: VoiceId) => void;
  onPttStart: () => void;
  onPttEnd: () => void;
  onToggleHotMic: () => void;
  onNoiseGateChange: (val: number) => void;
  onToggleProactive: () => void;
  onDspChange: (partial: Partial<DspSettings>) => void;
  onTestRadioCheck: () => void;
}

export const RadioDeckPanel: React.FC<RadioDeckPanelProps> = ({
  leadCallsign,
  wingmanCallsign,
  voiceName,
  isConnected,
  isTxActive,
  isRxActive,
  hotMic,
  hotMicGateOpen,
  noiseGateThreshold,
  proactiveThreatCallouts,
  dspSettings,
  txAnalyser,
  rxAnalyser,
  theme,
  isTestingSquelch,
  onVoiceChange,
  onPttStart,
  onPttEnd,
  onToggleHotMic,
  onNoiseGateChange,
  onToggleProactive,
  onDspChange,
  onTestRadioCheck,
}) => {
  const txLit = isTxActive || hotMicGateOpen;

  return (
    <section
      className="tactical-panel flex-1 flex flex-col p-4 gap-4 min-h-0"
      aria-label="Radio Deck and Push to Talk Controls"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: 'var(--border-panel)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <Waves className="w-4 h-4 shrink-0" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
          <h2 className="font-display text-xs sm:text-sm font-bold tracking-[0.11em] uppercase whitespace-nowrap" style={{ color: 'var(--phosphor)' }}>
            UHF Transceiver Deck
          </h2>
        </div>
        <span className="text-[11px] font-mono-tabular whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
          320–2800 Hz BP
        </span>
      </div>

      {/* Dual Oscilloscope Waveforms */}
      <div className="flex flex-col gap-3">
        <WaveformScope
          label="TX · LEAD MIC"
          sublabel={leadCallsign}
          analyser={txAnalyser}
          active={txLit}
          accentVariant="tx"
          theme={theme}
          testId="tx-waveform"
        />
        <WaveformScope
          label="RX · WINGMAN UHF"
          sublabel={wingmanCallsign}
          analyser={rxAnalyser}
          active={isRxActive}
          accentVariant="rx"
          theme={theme}
          testId="rx-waveform"
        />
      </div>

      {/* Oversized Tactile PTT Control */}
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          data-testid="ptt-button"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            onPttStart();
          }}
          onPointerUp={() => onPttEnd()}
          onPointerCancel={() => onPttEnd()}
          onLostPointerCapture={() => onPttEnd()}
          aria-pressed={isTxActive}
          className="w-full py-5 px-4 border-2 flex flex-col items-center justify-center gap-1 transition-all select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{
            backgroundColor: isTxActive
              ? 'var(--alert)'
              : 'var(--bg-panel-elevated)',
            borderColor: isTxActive ? 'var(--alert)' : 'var(--phosphor)',
            color: isTxActive ? '#0A0505' : 'var(--phosphor)',
            boxShadow: isTxActive
              ? '0 0 22px rgba(255, 84, 84, 0.35)'
              : 'inset 0 0 18px var(--phosphor-soft)',
          }}
        >
          <div className="flex items-center gap-2.5">
            {isTxActive ? (
              <Mic className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <MicOff className="w-5 h-5 shrink-0 opacity-85" aria-hidden="true" />
            )}
            <span className="font-display text-base font-bold tracking-[0.16em] uppercase">
              {isTxActive ? 'TRANSMITTING — MIC HOT' : 'PUSH TO TALK (HOLD SPACE)'}
            </span>
          </div>
          <span
            className="text-[11px] font-mono-tabular tracking-wider uppercase"
            style={{
              color: isTxActive ? '#1C0606' : 'var(--text-muted)',
            }}
          >
            {isConnected
              ? isTxActive
                ? '16 KHZ PCM TX · RELEASE TO SEND ACTIVITY END'
                : hotMic
                  ? 'AUTO VAD ARMED (650MS SILENCE) · SPACEBAR OVERRIDES'
                  : 'MANUAL PTT (INSTANT ACTIVITY END) · AUTO-BARGE-IN'
              : 'CONNECT RADIO ABOVE TO KEY LIVE TRANSMITTER'}
          </span>
        </button>

        {/* Hot Mic + Proactive Threat Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleHotMic}
            aria-pressed={hotMic}
            className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-mono-tabular border transition-colors cursor-pointer"
            style={{
              backgroundColor: hotMic ? 'var(--alert-soft)' : 'var(--bg-inset)',
              borderColor: hotMic ? 'var(--alert)' : 'var(--border-strong)',
              color: hotMic ? 'var(--alert)' : 'var(--text-primary)',
            }}
          >
            <span className="font-semibold tracking-wider uppercase whitespace-nowrap">Hot Mic</span>
            <span className="text-[11px] font-semibold">{hotMic ? 'ARMED' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleProactive}
            aria-pressed={proactiveThreatCallouts}
            className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-mono-tabular border transition-colors cursor-pointer"
            style={{
              backgroundColor: proactiveThreatCallouts ? 'var(--phosphor-soft)' : 'var(--bg-inset)',
              borderColor: proactiveThreatCallouts ? 'var(--phosphor)' : 'var(--border-strong)',
              color: proactiveThreatCallouts ? 'var(--phosphor)' : 'var(--text-muted)',
            }}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold tracking-wider uppercase whitespace-nowrap">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Threat Watch</span>
            </span>
            <span className="text-[11px] font-semibold">{proactiveThreatCallouts ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {hotMic && (
          <div
            className="px-3 py-2 border flex flex-col gap-2 text-[11px]"
            style={{
              backgroundColor: 'var(--alert-soft)',
              borderColor: 'var(--alert)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: 'var(--alert)' }} aria-hidden="true" />
              <span>Headphones strongly recommended in Hot Mic mode to prevent cockpit speaker feedback.</span>
            </div>
            <div className="flex items-center gap-3">
              <label htmlFor="noise-gate-slider" className="uppercase tracking-wider whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                Noise Gate
              </label>
              <input
                id="noise-gate-slider"
                type="range"
                min={5}
                max={120}
                value={Math.round(noiseGateThreshold * 1000)}
                onChange={(e) => onNoiseGateChange(Number(e.target.value) / 1000)}
                className="uhf-slider flex-1"
              />
              <span className="font-mono-tabular w-10 text-right">
                {Math.round(noiseGateThreshold * 1000)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Web Audio UHF DSP & Voice Controls */}
      <div className="flex flex-col gap-2.5 pt-2.5 border-t mt-auto" style={{ borderColor: 'var(--border-panel)' }}>
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
          <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-primary)' }}>
            UHF DSP &amp; Voice
          </span>
          <div className="flex items-center gap-1.5">
            <label htmlFor="voice-select" className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              VOICE
            </label>
            <select
              id="voice-select"
              value={voiceName}
              onChange={(e) => onVoiceChange(e.target.value as VoiceId)}
              aria-label="Co-Pilot Voice"
              className="px-2 py-0.5 text-[11px] font-mono-tabular font-semibold border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-strong)',
                color: 'var(--phosphor)',
              }}
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id} style={{ backgroundColor: '#0A160E', color: '#E2F8E9' }}>
                  {v.label} ({v.tone})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          {/* Radio Grit */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <label htmlFor="radio-grit-slider" className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Radio Grit (Overdrive)
              </label>
              <span style={{ color: 'var(--phosphor)' }}>{Math.round(dspSettings.grit * 100)}%</span>
            </div>
            <input
              id="radio-grit-slider"
              type="range"
              min={0}
              max={100}
              value={Math.round(dspSettings.grit * 100)}
              onChange={(e) => onDspChange({ grit: Number(e.target.value) / 100 })}
              className="uhf-slider"
            />
          </div>

          {/* Static Floor */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <label htmlFor="static-floor-slider" className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Static Floor (RX Gated)
              </label>
              <span style={{ color: 'var(--phosphor)' }}>{Math.round(dspSettings.staticLevel * 100)}%</span>
            </div>
            <input
              id="static-floor-slider"
              type="range"
              min={0}
              max={100}
              value={Math.round(dspSettings.staticLevel * 100)}
              onChange={(e) => onDspChange({ staticLevel: Number(e.target.value) / 100 })}
              className="uhf-slider"
            />
          </div>

          {/* RX Volume */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular">
              <label htmlFor="rx-volume-slider" className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                RX Headset Volume
              </label>
              <span style={{ color: 'var(--phosphor)' }}>{Math.round(dspSettings.volume * 100)}%</span>
            </div>
            <input
              id="rx-volume-slider"
              type="range"
              min={0}
              max={150}
              value={Math.round(dspSettings.volume * 100)}
              onChange={(e) => onDspChange({ volume: Number(e.target.value) / 100 })}
              className="uhf-slider"
            />
          </div>
        </div>

        {/* Squelch Clicks Toggle + Local Radio Check Test */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => onDspChange({ squelchClicks: !dspSettings.squelchClicks })}
            aria-pressed={dspSettings.squelchClicks}
            className="flex items-center justify-between px-3 py-2 text-xs font-mono-tabular border transition-colors whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: dspSettings.squelchClicks ? 'var(--phosphor-soft)' : 'var(--bg-inset)',
              borderColor: dspSettings.squelchClicks ? 'var(--phosphor)' : 'var(--border-strong)',
              color: dspSettings.squelchClicks ? 'var(--phosphor)' : 'var(--text-muted)',
            }}
          >
            <span className="uppercase font-semibold">Squelch Clicks</span>
            <span>{dspSettings.squelchClicks ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={onTestRadioCheck}
            disabled={isTestingSquelch}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-65"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--phosphor)',
              color: 'var(--phosphor)',
            }}
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isTestingSquelch ? 'Testing...' : 'Test Radio Check'}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
