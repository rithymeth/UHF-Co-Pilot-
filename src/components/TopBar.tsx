import React from 'react';
import { BookOpen, Power, Radio } from 'lucide-react';
import { ROLE_PRESETS, type PresetId, type RolePreset } from '../data/presets';

export type LinkStatus = 'OFFLINE' | 'CONNECTING' | 'STANDBY' | 'TX' | 'RX';

export type ResumeStatus = 'IDLE' | 'ARMED' | 'RESUMING';

interface TopBarProps {
  status: LinkStatus;
  isConnected: boolean;
  isConnecting: boolean;
  elapsedTime: string;
  resumeStatus: ResumeStatus;
  preset: RolePreset;
  leadCallsign: string;
  theme: 'green' | 'amber';
  scanlines: boolean;
  onCallsignChange: (value: string) => void;
  onCallsignCommit: () => void;
  onPresetChange: (presetId: PresetId) => void;
  onToggleConnect: () => void;
  onThemeChange: (theme: 'green' | 'amber') => void;
  onToggleScanlines: () => void;
  onOpenBrevity: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  status,
  isConnected,
  isConnecting,
  elapsedTime,
  resumeStatus,
  preset,
  leadCallsign,
  theme,
  scanlines,
  onCallsignChange,
  onCallsignCommit,
  onPresetChange,
  onToggleConnect,
  onThemeChange,
  onToggleScanlines,
  onOpenBrevity,
}) => {
  const ledColor =
    status === 'TX'
      ? 'var(--alert)'
      : status === 'RX'
        ? 'var(--phosphor)'
        : status === 'STANDBY'
          ? 'var(--phosphor)'
          : status === 'CONNECTING'
            ? 'var(--warn)'
            : 'var(--text-muted)';

  const resumeLabel =
    resumeStatus === 'RESUMING'
      ? 'RESUMING'
      : resumeStatus === 'ARMED'
        ? 'AUTO-RES'
        : 'COMP';

  return (
    <header
      className="w-full border-b px-3.5 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3 gap-y-2 shrink-0"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-panel)',
      }}
    >
      {/* Zone 1: Brand Title + Live Connection LED + Connect CTA + Session Timer */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 shrink-0 max-w-full">
        <div className="flex items-center gap-2 shrink-0">
          <Radio className="w-4 h-4 shrink-0" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
          <h1
            className="font-display text-base sm:text-lg font-bold tracking-[0.12em] whitespace-nowrap"
            style={{ color: 'var(--phosphor)' }}
          >
            UHF CO-PILOT
          </h1>
        </div>

        <div
          className="h-4 w-px hidden sm:block"
          style={{ backgroundColor: 'var(--border-strong)' }}
          aria-hidden="true"
        />

        <div
          className="flex items-center gap-1.5 font-mono-tabular text-xs font-semibold tracking-wider whitespace-nowrap"
          data-testid="connection-status"
          aria-live="polite"
        >
          <span
            className="inline-block w-2.5 h-2.5 shrink-0"
            style={{
              backgroundColor: ledColor,
              boxShadow: status === 'OFFLINE' ? 'none' : `0 0 8px ${ledColor}`,
            }}
            aria-hidden="true"
          />
          <span style={{ color: status === 'OFFLINE' ? 'var(--text-muted)' : ledColor }}>
            {status}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleConnect}
          disabled={isConnecting}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{
            backgroundColor: isConnected ? 'var(--alert-soft)' : 'var(--phosphor)',
            color: isConnected ? 'var(--alert)' : 'var(--text-on-phosphor)',
            borderColor: isConnected ? 'var(--alert)' : 'var(--phosphor)',
          }}
        >
          <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isConnecting ? 'Linking...' : isConnected ? 'Disconnect' : 'Connect Radio'}</span>
        </button>

        {/* Session Timer / Auto-Resume Indicator (Clean Unboxed Telemetry) */}
        <div
          className="flex items-center gap-1.5 text-[11px] font-mono-tabular whitespace-nowrap pl-1"
          data-testid="session-timer"
          title="Elapsed sortie timer and automatic context compression / session resumption status"
        >
          <span style={{ color: isConnected ? 'var(--text-primary)' : 'var(--text-muted)' }}>
            {elapsedTime}
          </span>
          <span aria-hidden="true" style={{ color: 'var(--border-strong)' }}>
            /
          </span>
          <span
            className="font-semibold tracking-wider"
            style={{
              color:
                resumeStatus === 'RESUMING'
                  ? 'var(--warn)'
                  : resumeStatus === 'ARMED'
                    ? 'var(--phosphor)'
                    : 'var(--text-muted)',
            }}
          >
            {resumeLabel}
          </span>
        </div>
      </div>

      {/* Zone 2: Frequency Readout, Editable Callsign, Role Preset */}
      <div className="flex flex-wrap xl:flex-nowrap items-center gap-x-3 gap-y-2 min-w-0 max-w-full">
        <div className="flex items-baseline gap-1.5 whitespace-nowrap shrink-0">
          <span className="text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            FREQ
          </span>
          <span
            className="font-mono-tabular text-xs sm:text-sm font-bold tracking-wider"
            style={{ color: 'var(--phosphor)' }}
            data-testid="active-frequency"
          >
            {preset.frequency}
          </span>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <label
            htmlFor="lead-callsign-input"
            className="text-[11px] uppercase tracking-wider whitespace-nowrap shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            LEAD
          </label>
          <input
            id="lead-callsign-input"
            type="text"
            value={leadCallsign}
            onChange={(e) => onCallsignChange(e.target.value.toUpperCase())}
            onBlur={onCallsignCommit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onCallsignCommit();
                (e.target as HTMLInputElement).blur();
              }
            }}
            maxLength={20}
            spellCheck={false}
            aria-label="Flight Lead Callsign"
            className="w-28 px-2 py-1 text-xs font-mono-tabular font-semibold tracking-wider uppercase border focus-visible:outline-2 focus-visible:outline-offset-1"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-strong)',
              color: 'var(--phosphor)',
            }}
          />
        </div>

        <div className="flex items-center gap-1.5 min-w-0 max-w-full">
          <label
            htmlFor="role-preset-select"
            className="text-[11px] uppercase tracking-wider whitespace-nowrap shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            ROLE
          </label>
          <select
            id="role-preset-select"
            value={preset.id}
            onChange={(e) => onPresetChange(e.target.value as PresetId)}
            aria-label="Role Preset"
            className="max-w-full min-w-0 px-2 py-1 text-xs font-mono-tabular font-semibold tracking-wide border cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {ROLE_PRESETS.map((item) => (
              <option key={item.id} value={item.id} style={{ backgroundColor: '#0A160E', color: '#E2F8E9' }}>
                {item.shortLabel}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Zone 3: Brevity/Tuning Reference + CRT Scanlines + Green/Amber Theme Switch */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenBrevity}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1"
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
          <span>Brevity</span>
        </button>

        <button
          type="button"
          onClick={onToggleScanlines}
          aria-pressed={scanlines}
          className="px-2 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1"
          style={{
            backgroundColor: scanlines ? 'var(--phosphor-soft)' : 'var(--bg-inset)',
            borderColor: scanlines ? 'var(--phosphor)' : 'var(--border-strong)',
            color: scanlines ? 'var(--phosphor)' : 'var(--text-muted)',
          }}
        >
          CRT {scanlines ? 'ON' : 'OFF'}
        </button>

        <div
          className="inline-flex border"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
          role="group"
          aria-label="Phosphor Theme"
        >
          <button
            type="button"
            onClick={() => onThemeChange('green')}
            aria-pressed={theme === 'green'}
            className="px-2 py-1.5 text-xs font-semibold tracking-wider whitespace-nowrap cursor-pointer transition-colors"
            style={{
              backgroundColor: theme === 'green' ? 'var(--phosphor)' : 'transparent',
              color: theme === 'green' ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
            }}
          >
            GRN
          </button>
          <button
            type="button"
            onClick={() => onThemeChange('amber')}
            aria-pressed={theme === 'amber'}
            className="px-2 py-1.5 text-xs font-semibold tracking-wider whitespace-nowrap cursor-pointer transition-colors"
            style={{
              backgroundColor: theme === 'amber' ? 'var(--phosphor)' : 'transparent',
              color: theme === 'amber' ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
            }}
          >
            AMB
          </button>
        </div>
      </div>
    </header>
  );
};
