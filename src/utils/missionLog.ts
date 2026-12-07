import type { PresetId } from '../data/presets';
import type { StationContext } from '../data/playerStations';
import type { NormalizedCropRect } from './frameMath';

export type CommsDirection = 'TX' | 'RX' | 'SYS';

export interface CommsLogEntry {
  id: string;
  timestamp: string; // HH:MM:SS
  isoTime: string;
  direction: CommsDirection;
  callsign: string;
  text: string;
  channel?: string;
  kind?: 'voice' | 'chip' | 'status' | 'test' | 'error';
}

export interface MissionLogExport {
  schemaVersion: '1.0';
  app: 'UHF CO-PILOT';
  exportedAt: string;
  session: {
    presetId: PresetId;
    stationContext?: StationContext;
    presetName: string;
    wingmanCallsign: string;
    leadCallsign: string;
    frequency: string;
    theme: 'green' | 'amber';
  };
  config: {
    fps: number;
    jpegQuality: number;
    maxFrameWidth: number;
    cropRegion: NormalizedCropRect | null;
    radioGrit: number;
    staticFloor: number;
    rxVolume: number;
    squelchClicks: boolean;
    hotMic: boolean;
    proactiveThreatCallouts: boolean;
  };
  transcript: Array<{
    timestamp: string;
    isoTime: string;
    direction: CommsDirection;
    callsign: string;
    text: string;
    kind: string;
  }>;
}

export function formatClockTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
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

export function buildMissionLogExport(
  entries: CommsLogEntry[],
  session: MissionLogExport['session'],
  config: MissionLogExport['config'],
  now: Date = new Date()
): MissionLogExport {
  return {
    schemaVersion: '1.0',
    app: 'UHF CO-PILOT',
    exportedAt: now.toISOString(),
    session,
    config,
    transcript: entries.map((e) => ({
      timestamp: e.timestamp,
      isoTime: e.isoTime,
      direction: e.direction,
      callsign: e.callsign,
      text: e.text,
      kind: e.kind ?? 'voice',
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
