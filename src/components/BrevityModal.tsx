import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BREVITY_LEXICON, TUNING_CHECKLIST, type RolePreset, type VoiceId } from '../data/presets';

interface BrevityModalProps {
  open: boolean;
  preset: RolePreset;
  voiceName: VoiceId;
  onClose: () => void;
}

export const BrevityModal: React.FC<BrevityModalProps> = ({ open, preset, voiceName, onClose }) => {
  const [tab, setTab] = useState<'lexicon' | 'tuning'>('lexicon');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brevity-modal-title"
      onClick={onClose}
    >
      <div
        className="tactical-panel w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--border-panel)' }}
        >
          <div>
            <h2
              id="brevity-modal-title"
              className="font-display text-base font-bold tracking-[0.12em] uppercase"
              style={{ color: 'var(--phosphor)' }}
            >
              Kneeboard Reference &amp; Sim Tuning
            </h2>
            <p className="text-[11px] font-mono-tabular mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Active Role: {preset.name} ({preset.callsign}) · {preset.frequency} · Voice: {voiceName}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex border"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
              role="tablist"
              aria-label="Reference sections"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'lexicon'}
                onClick={() => setTab('lexicon')}
                className="px-2.5 py-1 text-[11px] font-mono-tabular font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: tab === 'lexicon' ? 'var(--phosphor)' : 'transparent',
                  color: tab === 'lexicon' ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
                }}
              >
                Brevity Lexicon
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'tuning'}
                onClick={() => setTab('tuning')}
                className="px-2.5 py-1 text-[11px] font-mono-tabular font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: tab === 'tuning' ? 'var(--phosphor)' : 'transparent',
                  color: tab === 'tuning' ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
                }}
              >
                Tuning Checklist
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close kneeboard reference"
              className="p-1.5 border cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="uhf-scroll overflow-y-auto p-5">
          {tab === 'lexicon' ? (
            <table className="w-full text-left border-collapse text-xs font-mono-tabular">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
                >
                  <th className="py-2 pr-4 font-semibold">Code</th>
                  <th className="py-2 pr-4 font-semibold">Meaning</th>
                  <th className="py-2 font-semibold">Typical Usage</th>
                </tr>
              </thead>
              <tbody>
                {BREVITY_LEXICON.map((row) => (
                  <tr
                    key={row.code}
                    className="border-b align-top"
                    style={{ borderColor: 'var(--border-panel)' }}
                  >
                    <td className="py-2.5 pr-4 font-semibold whitespace-nowrap" style={{ color: 'var(--phosphor)' }}>
                      {row.code}
                    </td>
                    <td className="py-2.5 pr-4" style={{ color: 'var(--text-primary)' }}>
                      {row.meaning}
                    </td>
                    <td className="py-2.5" style={{ color: 'var(--text-muted)' }}>
                      {row.usage}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <ol className="space-y-3 text-xs font-mono-tabular">
              {TUNING_CHECKLIST.map((item, idx) => (
                <li
                  key={item.title}
                  className="border-b pb-3 last:border-b-0 last:pb-0 space-y-1"
                  style={{ borderColor: 'var(--border-panel)' }}
                >
                  <div className="font-semibold" style={{ color: 'var(--phosphor)' }}>
                    {String(idx + 1).padStart(2, '0')}. {item.title}
                  </div>
                  <p className="leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {item.detail}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
