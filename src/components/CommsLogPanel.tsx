import React, { useEffect, useRef, useState } from 'react';
import { CheckSquare, Download, Plus, ScrollText, Send, Square, Trash2, X } from 'lucide-react';
import { QUICK_CHIPS, type PresetId, type QuickChip } from '../data/presets';
import type { CommsLogEntry } from '../utils/missionLog';
import type { MissionSummarySnapshot } from '../utils/missionSummary';

export type CommsPanelView = 'log' | 'summary';

interface CommsLogPanelProps {
  entries: CommsLogEntry[];
  presetId: PresetId;
  presetName: string;
  isConnected: boolean;
  sessionStartedLabel: string;
  summary: MissionSummarySnapshot;
  onTriggerChip: (chip: QuickChip) => void;
  onSendManualText: (text: string) => void;
  onToggleObjective: (id: string, nextCompleted: boolean) => void;
  onAddCustomObjective: (label: string) => void;
  onRemoveCustomObjective: (id: string) => void;
  onExportLog: () => void;
  onClearLog: () => void;
}

export const CommsLogPanel: React.FC<CommsLogPanelProps> = ({
  entries,
  presetId,
  presetName,
  isConnected,
  sessionStartedLabel,
  summary,
  onTriggerChip,
  onSendManualText,
  onToggleObjective,
  onAddCustomObjective,
  onRemoveCustomObjective,
  onExportLog,
  onClearLog,
}) => {
  const [activeView, setActiveView] = useState<CommsPanelView>('log');
  const [manualText, setManualText] = useState('');
  const [newObjective, setNewObjective] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeView !== 'log') return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [entries, activeView]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualText.trim();
    if (!cleaned) return;
    onSendManualText(cleaned);
    setManualText('');
  };

  const handleAddObjective = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newObjective.trim();
    if (!cleaned) return;
    onAddCustomObjective(cleaned);
    setNewObjective('');
  };

  const completionPct =
    summary.objectivesTotal > 0
      ? Math.round((summary.objectivesCompleted / summary.objectivesTotal) * 100)
      : 0;

  return (
    <section
      className="tactical-panel flex-1 flex flex-col p-4 gap-3.5 min-h-0"
      aria-label="Mission Comms Log and Session Summary"
    >
      {/* Header + LOG / SUMMARY View Switcher */}
      <div
        className="flex items-center justify-between gap-2 border-b pb-2.5"
        style={{ borderColor: 'var(--border-panel)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <ScrollText className="w-4 h-4 shrink-0" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
          <h2
            className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] uppercase truncate"
            style={{ color: 'var(--phosphor)' }}
          >
            Mission Comms Log
          </h2>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className="text-[11px] font-mono-tabular whitespace-nowrap hidden sm:inline"
            style={{ color: 'var(--text-muted)' }}
            data-testid="log-count"
          >
            {summary.transmissions.total} TX/RX
          </span>
          <div
            className="inline-flex border"
            style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
            role="tablist"
            aria-label="Comms Panel View"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'log'}
              onClick={() => setActiveView('log')}
              className="px-2.5 py-1 text-[11px] font-mono-tabular font-semibold tracking-wider uppercase whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: activeView === 'log' ? 'var(--phosphor)' : 'transparent',
                color: activeView === 'log' ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
              }}
            >
              Log
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'summary'}
              onClick={() => setActiveView('summary')}
              className="px-2.5 py-1 text-[11px] font-mono-tabular font-semibold tracking-wider uppercase whitespace-nowrap cursor-pointer transition-colors"
              style={{
                backgroundColor: activeView === 'summary' ? 'var(--phosphor)' : 'transparent',
                color: activeView === 'summary' ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
              }}
            >
              Summary
            </button>
          </div>
        </div>
      </div>

      {activeView === 'log' ? (
        <>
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
                <p
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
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
        </>
      ) : (
        /* Session Summary View */
        <div
          className="flex-1 min-h-0 flex flex-col gap-3.5 overflow-hidden"
          role="tabpanel"
          aria-label="Current Session Summary"
          data-testid="comms-summary-view"
        >
          {/* Key Sortie Telemetry Strip (Duration & Radio Transmissions) */}
          <div
            className="grid grid-cols-2 border divide-x"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-strong)',
              ['--tw-divide-opacity' as string]: 1,
            }}
          >
            <div className="p-3 space-y-1" style={{ borderColor: 'var(--border-panel)' }}>
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Session Duration
              </div>
              <div
                className="text-xl font-mono-tabular font-bold tracking-wider"
                style={{ color: 'var(--phosphor)' }}
                data-testid="summary-duration"
              >
                {summary.durationFormatted}
              </div>
              <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                Started {sessionStartedLabel}
              </div>
            </div>

            <div className="p-3 space-y-1" style={{ borderColor: 'var(--border-strong)' }}>
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Radio Transmissions
              </div>
              <div
                className="text-xl font-mono-tabular font-bold tracking-wider"
                style={{ color: 'var(--phosphor)' }}
                data-testid="summary-transmissions"
              >
                {summary.transmissions.total}
              </div>
              <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                {summary.transmissions.tx} TX · {summary.transmissions.rx} RX
                {summary.transmissions.sys > 0 ? ` · ${summary.transmissions.sys} SYS` : ''}
              </div>
            </div>
          </div>

          {/* Primary Objectives Completed Section */}
          <div className="flex-1 min-h-0 flex flex-col gap-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Primary Objectives
                </span>
                <span
                  className="font-semibold tracking-wider"
                  style={{ color: 'var(--phosphor)' }}
                  data-testid="summary-objectives-count"
                >
                  {summary.objectivesCompleted} / {summary.objectivesTotal} COMPLETED
                </span>
              </div>

              <div
                className="w-full h-1.5 overflow-hidden"
                style={{ backgroundColor: 'var(--bg-inset)', border: '1px solid var(--border-strong)' }}
                aria-hidden="true"
              >
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${completionPct}%`,
                    backgroundColor: 'var(--phosphor)',
                  }}
                />
              </div>

              <p className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                {presetName} · Auto-tracked from radio traffic or check manually
              </p>
            </div>

            {/* Scrollable Objectives Checklist */}
            <div
              className="uhf-scroll flex-1 min-h-[140px] overflow-y-auto border divide-y"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-strong)',
              }}
              data-testid="summary-objectives-list"
            >
              {summary.objectives.map((obj) => (
                <div
                  key={obj.id}
                  className="flex items-center gap-2 px-3 py-2.5 text-xs font-mono-tabular"
                  style={{ borderColor: 'var(--border-panel)' }}
                >
                  <button
                    type="button"
                    onClick={() => onToggleObjective(obj.id, !obj.completed)}
                    aria-pressed={obj.completed}
                    className="flex-1 flex items-start gap-2.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    {obj.completed ? (
                      <CheckSquare
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: 'var(--phosphor)' }}
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: 'var(--text-muted)' }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex-1 min-w-0">
                      <span
                        className="block leading-snug"
                        style={{
                          color: obj.completed ? 'var(--phosphor)' : 'var(--text-primary)',
                        }}
                      >
                        {obj.label}
                      </span>
                      <span className="block text-[10px] mt-0.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        {obj.completed
                          ? obj.source === 'auto' && obj.completedAt
                            ? `Auto-logged · ${obj.completedAt}`
                            : 'Completed · Manual'
                          : 'Pending'}
                      </span>
                    </span>
                  </button>

                  {obj.isCustom && (
                    <button
                      type="button"
                      onClick={() => onRemoveCustomObjective(obj.id)}
                      aria-label={`Remove objective ${obj.label}`}
                      className="p-1 cursor-pointer transition-colors shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Add Custom Mission Objective */}
            <form onSubmit={handleAddObjective} className="flex gap-2">
              <label htmlFor="add-objective-input" className="sr-only">
                Add mission objective
              </label>
              <input
                id="add-objective-input"
                type="text"
                value={newObjective}
                onChange={(e) => setNewObjective(e.target.value)}
                placeholder="Add primary objective..."
                maxLength={80}
                className="flex-1 min-w-0 px-2.5 py-2 text-xs font-mono-tabular border focus-visible:outline-2 focus-visible:outline-offset-1"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={!newObjective.trim()}
                aria-label="Add mission objective"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--phosphor-soft)',
                  borderColor: 'var(--phosphor)',
                  color: 'var(--phosphor)',
                }}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Add</span>
              </button>
            </form>
          </div>
        </div>
      )}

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
