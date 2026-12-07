import React, { useEffect, useRef, useState } from 'react';
import { Download, ScrollText, Send, Trash2 } from 'lucide-react';
import { QUICK_CHIPS, type PresetId, type QuickChip } from '../data/presets';
import type { CommsLogEntry } from '../utils/missionLog';

interface CommsLogPanelProps {
  entries: CommsLogEntry[];
  presetId: PresetId;
  isConnected: boolean;
  onTriggerChip: (chip: QuickChip) => void;
  onSendManualText: (text: string) => void;
  onExportLog: () => void;
  onClearLog: () => void;
}

export const CommsLogPanel: React.FC<CommsLogPanelProps> = ({
  entries,
  presetId,
  isConnected,
  onTriggerChip,
  onSendManualText,
  onExportLog,
  onClearLog,
}) => {
  const [manualText, setManualText] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualText.trim();
    if (!cleaned) return;
    onSendManualText(cleaned);
    setManualText('');
  };

  return (
    <section
      className="tactical-panel flex-1 flex flex-col p-4 gap-3.5 min-h-0"
      aria-label="Mission Comms Log and Quick Context Chips"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: 'var(--border-panel)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <ScrollText className="w-4 h-4 shrink-0" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
          <h2 className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] uppercase truncate" style={{ color: 'var(--phosphor)' }}>
            Mission Comms Log
          </h2>
        </div>
        <span className="text-[11px] font-mono-tabular whitespace-nowrap" style={{ color: 'var(--text-muted)' }} data-testid="log-count">
          {entries.length} {entries.length === 1 ? 'MSG' : 'MSGS'}
        </span>
      </div>

      {/* Quick Context Chips */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono-tabular">
          <span className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Quick Context Injectors
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            {isConnected ? 'ONE-CLICK RX' : 'CONNECT TO SEND'}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick Context Prompts">
          {QUICK_CHIPS.map((chip) => {
            const isHighlighted = chip.highlightOnPresets?.includes(presetId) ?? false;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onTriggerChip(chip)}
                data-highlighted={isHighlighted ? 'true' : 'false'}
                className="px-2.5 py-1.5 text-[11px] font-mono-tabular font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1"
                style={{
                  backgroundColor: isHighlighted ? 'var(--phosphor)' : 'var(--bg-inset)',
                  borderColor: isHighlighted ? 'var(--phosphor)' : 'var(--border-strong)',
                  color: isHighlighted ? 'var(--text-on-phosphor)' : 'var(--text-primary)',
                }}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Auto-Scrolling Timestamped Transcript */}
      <div
        ref={scrollRef}
        data-testid="comms-transcript"
        className="uhf-scroll flex-1 min-h-[200px] overflow-y-auto border p-3 space-y-2 text-xs font-mono-tabular"
        style={{
          backgroundColor: 'var(--bg-inset)',
          borderColor: 'var(--border-strong)',
        }}
        role="log"
        aria-live="polite"
      >
        {entries.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8 gap-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Frequency Clear — No Traffic Logged
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Connect radio and hold Spacebar or trigger a quick context prompt.
            </p>
          </div>
        ) : (
          entries.map((entry) => {
            const isErr = entry.kind === 'error';
            const dirColor = isErr
              ? 'var(--alert)'
              : entry.direction === 'RX'
                ? 'var(--phosphor)'
                : entry.direction === 'TX'
                  ? 'var(--warn)'
                  : 'var(--text-muted)';

            return (
              <div
                key={entry.id}
                className="leading-relaxed border-b pb-2 last:border-b-0 last:pb-0"
                style={{ borderColor: 'var(--border-panel)' }}
              >
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    [{entry.timestamp}]
                  </span>
                  <span className="text-[11px] font-bold tracking-wider" style={{ color: dirColor }}>
                    {entry.direction}
                  </span>
                  <span className="text-[11px] font-semibold tracking-wide" style={{ color: dirColor }}>
                    {entry.callsign}:
                  </span>
                  <span
                    className="break-words"
                    style={{
                      color: isErr ? 'var(--alert)' : 'var(--text-primary)',
                    }}
                  >
                    {entry.text}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Text Radio Transmit Fallback */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <label htmlFor="manual-comms-input" className="sr-only">
          Send text radio message
        </label>
        <input
          id="manual-comms-input"
          type="text"
          value={manualText}
          onChange={(e) => setManualText(e.target.value)}
          placeholder={isConnected ? 'Key text call to wingman...' : 'Connect radio to transmit text...'}
          className="flex-1 min-w-0 px-2.5 py-2 text-xs font-mono-tabular border focus-visible:outline-2 focus-visible:outline-offset-1"
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        />
        <button
          type="submit"
          disabled={!manualText.trim()}
          aria-label="Send radio text message"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{
            backgroundColor: 'var(--phosphor-soft)',
            borderColor: 'var(--phosphor)',
            color: 'var(--phosphor)',
          }}
        >
          <Send className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>TX</span>
        </button>
      </form>

      {/* Export JSON + Clear Log Controls */}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-panel)' }}>
        <button
          type="button"
          onClick={onExportLog}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--phosphor)',
            color: 'var(--phosphor)',
          }}
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Export Log (.JSON)</span>
        </button>

        <button
          type="button"
          onClick={onClearLog}
          disabled={entries.length === 0}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Clear Log</span>
        </button>
      </div>
    </section>
  );
};
