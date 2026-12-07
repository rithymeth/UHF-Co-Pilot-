import type { PresetExportKey } from '../data/presets';
import type { MediaResolutionOption, NormalizedCropRect } from './frameMath';

export type CommsDirection = 'TX' | 'RX' | 'SYS';

export type TranscriptSource = 'voice' | 'live_api' | 'quick_chip' | 'text' | 'system' | 'dsp_test';

export interface CommsLogEntry {
  id: string;
  timestamp: string; // HH:MM:SS display clock
  isoTime: string; // ISO-8601 UTC timestamp
  direction: CommsDirection;
  callsign: string;
  text: string;
  source?: TranscriptSource;
  kind?: 'voice' | 'chip' | 'status' | 'test' | 'error';
}

export interface MissionLogExport {
  sessionId: string;
  model: string;
  startedAt: string;
  leadCallsign: string;
  activePreset: PresetExportKey;
  frequencyMHz: string;
  frameRateFps: number;
  mediaResolution: MediaResolutionOption;
  regionCrop: {
    enabled: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
  };
  transcript: Array<{
    timestamp: string;
    direction: CommsDirection;
    sender: string;
    source: TranscriptSource;
    text: string;
  }>;
}

export interface MissionLogSessionMeta {
  sessionId: string;
  model: string;
  startedAt: string;
  leadCallsign: string;
  activePreset: PresetExportKey;
  frequencyMHz: string;
  frameRateFps: number;
  mediaResolution: MediaResolutionOption;
  cropRegion: NormalizedCropRect | null;
}

export function generateSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatClockTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatElapsedTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function formatExportFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  return `uhf-copilot-log-${y}${m}${d}-${hh}${mm}.json`;
}

function inferSource(entry: CommsLogEntry): TranscriptSource {
  if (entry.source) return entry.source;
  if (entry.direction === 'RX') return 'live_api';
  if (entry.kind === 'chip') return 'quick_chip';
  if (entry.kind === 'test') return 'dsp_test';
  if (entry.direction === 'SYS') return 'system';
  return 'voice';
}

export function buildMissionLogExport(
  entries: CommsLogEntry[],
  meta: MissionLogSessionMeta
): MissionLogExport {
  const crop = meta.cropRegion;
  const round2 = (n: number) => Math.round(n * 1000) / 1000;

  return {
    sessionId: meta.sessionId,
    model: meta.model,
    startedAt: meta.startedAt,
    leadCallsign: meta.leadCallsign,
    activePreset: meta.activePreset,
    frequencyMHz: meta.frequencyMHz,
    frameRateFps: meta.frameRateFps,
    mediaResolution: meta.mediaResolution,
    regionCrop: crop
      ? {
          enabled: true,
          x: round2(crop.x),
          y: round2(crop.y),
          width: round2(crop.width),
          height: round2(crop.height),
        }
      : {
          enabled: false,
          x: 0,
          y: 0,
          width: 1,
          height: 1,
        },
    transcript: entries.map((e) => ({
      timestamp: e.isoTime,
      direction: e.direction,
      sender: e.callsign,
      source: inferSource(e),
      text: e.text,
    })),
  };
}

export function shouldTriggerSpacePtt(target: {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
} | null): boolean {
  if (!target) return true;
  if (target.isContentEditable) return false;
  const tag = (target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
    return false;
  }
  const role = target.getAttribute?.('role');
  if (role === 'textbox' || role === 'combobox' || role === 'slider') {
    return false;
  }
  return true;
}
