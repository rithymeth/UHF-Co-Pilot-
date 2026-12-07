import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { BREVITY_LEXICON, type RolePreset } from '../data/presets';

interface BrevityModalProps {
  open: boolean;
  preset: RolePreset;
  onClose: () => void;
}

export const BrevityModal: React.FC<BrevityModalProps> = ({ open, preset, onClose }) => {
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
          className="flex items-center justify-between gap-4 px-5 py-3.5 border-b"
          style={{ borderColor: 'var(--border-panel)' }}
        >
          <div>
            <h2
              id="brevity-modal-title"
              className="font-display text-base font-bold tracking-[0.12em] uppercase"
              style={{ color: 'var(--phosphor)' }}
            >
              Tactical Brevity Quick-Reference Lexicon
            </h2>
            <p className="text-[11px] font-mono-tabular mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Active Role: {preset.name} ({preset.callsign}) · {preset.frequency} · Voice: {preset.voiceName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close brevity lexicon"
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

        <div className="uhf-scroll overflow-y-auto p-5">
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
        </div>
      </div>
    </div>
  );
};
