import type { PresetId } from '../data/presets';
import type { CommsLogEntry } from './missionLog';

export interface ObjectiveTemplate {
  id: string;
  label: string;
  keywords: string[];
}

export interface SessionObjective {
  id: string;
  label: string;
  completed: boolean;
  source: 'auto' | 'manual' | 'pending';
  completedAt?: string;
  isCustom?: boolean;
}

export interface TransmissionStats {
  total: number;
  tx: number;
  rx: number;
  sys: number;
}

export interface MissionSummarySnapshot {
  durationMs: number;
  durationFormatted: string;
  transmissions: TransmissionStats;
  objectivesCompleted: number;
  objectivesTotal: number;
  objectives: SessionObjective[];
}

export const PRESET_OBJECTIVES: Record<PresetId, ObjectiveTemplate[]> = {
  rio: [
    {
      id: 'rio-radio-check',
      label: 'Confirm UHF Strike radio check',
      keywords: ['radio check', 'loud and clear', 'lima charlie', 'roger', 'copy'],
    },
    {
      id: 'rio-picture',
      label: 'Acquire tactical picture / bogey dope',
      keywords: ['check picture', 'picture', 'bogey dope', 'braa', 'tally', 'clean'],
    },
    {
      id: 'rio-threat',
      label: 'Complete RWR & immediate threat sweep',
      keywords: ['threat check', 'spike', 'nails', 'mud', 'missile', 'break'],
    },
    {
      id: 'rio-engage-state',
      label: 'Declare contact or verify fuel / ordnance state',
      keywords: ['declare', 'say state', 'fuel', 'bingo', 'fox 1', 'fox 2', 'fox 3', 'splash', 'winchester'],
    },
  ],
  awacs: [
    {
      id: 'awacs-checkin',
      label: 'Check in on UHF Tactical Control',
      keywords: ['radio check', 'magic', 'check in', 'loud and clear', 'copy'],
    },
    {
      id: 'awacs-picture',
      label: 'Obtain full sector air picture',
      keywords: ['check picture', 'picture', 'groups', 'azimuth', 'clean'],
    },
    {
      id: 'awacs-bogey-dope',
      label: 'Receive closest threat BRAA (Bogey Dope)',
      keywords: ['bogey dope', 'braa', 'pop-up', 'merged'],
    },
    {
      id: 'awacs-declare',
      label: 'Confirm target declaration & intercept commit',
      keywords: ['declare', 'bandit', 'hostile', 'friendly', 'bogey', 'commit', 'out'],
    },
  ],
  lso: [
    {
      id: 'lso-checkin',
      label: 'Check in with Carrier Tower / LSO',
      keywords: ['radio check', 'paddles', 'loud and clear', 'roger'],
    },
    {
      id: 'lso-ball',
      label: 'Call the ball entering the groove',
      keywords: ['roger ball', 'ball', 'groove', 'clara'],
    },
    {
      id: 'lso-approach',
      label: 'Fly glideslope, lineup, and AoA calls',
      keywords: ['high', 'low', 'lineup', 'aoa', 'power', 'fast', 'slow', 'attitude', 'needles'],
    },
    {
      id: 'lso-recovery',
      label: 'Complete arrested trap or execute wave-off',
      keywords: ['nice wire', 'wire', 'trap', 'bolter', 'wave off'],
    },
  ],
  orbital: [
    {
      id: 'orb-comm-check',
      label: 'Verify encrypted Subspace CH-04 link',
      keywords: ['radio check', 'vanguard', 'channel 04', 'loud and clear', 'copy'],
    },
    {
      id: 'orb-sensors',
      label: 'Run passive sensor & contact scan',
      keywords: ['check picture', 'threat check', 'bogey dope', 'declare', 'contact', 'sensors'],
    },
    {
      id: 'orb-combat-status',
      label: 'Verify shield quadrants & capacitor status',
      keywords: ['say state', 'shield', 'capacitor', 'flare', 'chaff', 'quantum', 'fuel'],
    },
    {
      id: 'orb-docking',
      label: 'Confirm orbital vector or hangar clearance',
      keywords: ['hangar', 'docking', 'retro', 'gear', 'orbital', 'coupled', 'clearance'],
    },
  ],
};

export function formatDurationMs(ms: number): string {
  const safeSeconds = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function computeTransmissionCounts(entries: CommsLogEntry[]): TransmissionStats {
  let tx = 0;
  let rx = 0;
  let sys = 0;
  for (const entry of entries) {
    if (entry.direction === 'TX') tx++;
    else if (entry.direction === 'RX') rx++;
    else sys++;
  }
  return {
    total: tx + rx,
    tx,
    rx,
    sys,
  };
}

export function evaluateSessionObjectives(
  presetId: PresetId,
  entries: CommsLogEntry[],
  manualOverrides: Record<string, boolean>,
  customObjectives: Array<{ id: string; label: string; completed: boolean }>
): SessionObjective[] {
  const templates = PRESET_OBJECTIVES[presetId] ?? PRESET_OBJECTIVES.rio;
  const radioEntries = entries.filter((e) => e.direction === 'TX' || e.direction === 'RX');

  const presetResults: SessionObjective[] = templates.map((tpl) => {
    // Detect first matching TX or RX transmission
    let matchedAt: string | undefined;
    for (const entry of radioEntries) {
      const lower = entry.text.toLowerCase();
      if (tpl.keywords.some((kw) => lower.includes(kw))) {
        matchedAt = entry.timestamp;
        break;
      }
    }

    const hasManualOverride = Object.prototype.hasOwnProperty.call(manualOverrides, tpl.id);
    if (hasManualOverride) {
      const completed = Boolean(manualOverrides[tpl.id]);
      return {
        id: tpl.id,
        label: tpl.label,
        completed,
        source: completed ? 'manual' : 'pending',
        completedAt: completed ? matchedAt : undefined,
      };
    }

    if (matchedAt) {
      return {
        id: tpl.id,
        label: tpl.label,
        completed: true,
        source: 'auto',
        completedAt: matchedAt,
      };
    }

    return {
      id: tpl.id,
      label: tpl.label,
      completed: false,
      source: 'pending',
    };
  });

  const customResults: SessionObjective[] = customObjectives.map((item) => ({
    id: item.id,
    label: item.label,
    completed: item.completed,
    source: item.completed ? 'manual' : 'pending',
    isCustom: true,
  }));

  return [...presetResults, ...customResults];
}

export function buildMissionSummarySnapshot(
  presetId: PresetId,
  entries: CommsLogEntry[],
  durationMs: number,
  manualOverrides: Record<string, boolean>,
  customObjectives: Array<{ id: string; label: string; completed: boolean }>
): MissionSummarySnapshot {
  const transmissions = computeTransmissionCounts(entries);
  const objectives = evaluateSessionObjectives(presetId, entries, manualOverrides, customObjectives);
  const objectivesCompleted = objectives.filter((o) => o.completed).length;

  return {
    durationMs: Math.max(0, durationMs),
    durationFormatted: formatDurationMs(durationMs),
    transmissions,
    objectivesCompleted,
    objectivesTotal: objectives.length,
    objectives,
  };
}
