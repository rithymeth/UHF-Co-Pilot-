export type PresetId = 'rio' | 'awacs' | 'lso' | 'orbital';

export type PresetExportKey = 'cold_war_rio' | 'awacs_gci' | 'carrier_lso' | 'orbital_atc';

export type VoiceId = 'Kore' | 'Orus' | 'Erinome' | 'Schedar' | 'Charon' | 'Fenrir';

export interface VoiceOption {
  id: VoiceId;
  label: string;
  tone: string;
}

export interface RolePreset {
  id: PresetId;
  exportKey: PresetExportKey;
  name: string;
  shortLabel: string;
  callsign: string;
  era: string;
  frequency: string;
  frequencyMHz: string;
  channelLabel: string;
  voiceName: VoiceId;
  description: string;
  highlightChips: string[];
  systemInstructionTemplate: string;
}

export interface BrevityCode {
  code: string;
  meaning: string;
  usage: string;
}

export interface TuningChecklistItem {
  title: string;
  detail: string;
}

export interface QuickChip {
  id: string;
  label: string;
  prompt: string;
  highlightOnPresets?: PresetId[];
}

export const DEFAULT_LEAD_CALLSIGN = 'SHOWTIME 1-1';

export const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'Kore', label: 'Kore', tone: 'Firm' },
  { id: 'Orus', label: 'Orus', tone: 'Firm' },
  { id: 'Erinome', label: 'Erinome', tone: 'Clear' },
  { id: 'Schedar', label: 'Schedar', tone: 'Even' },
  { id: 'Charon', label: 'Charon', tone: 'Crisp' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Deep' },
];

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'rio',
    exportKey: 'cold_war_rio',
    name: 'Cold War Naval RIO / Wingman',
    shortLabel: 'SHOWTIME 1-2 · RIO',
    callsign: 'SHOWTIME 1-2',
    era: '1980s F-14 Era',
    frequency: '305.400 MHz',
    frequencyMHz: '305.400',
    channelLabel: 'UHF STRIKE / GUARD',
    voiceName: 'Orus',
    description: 'Tactical wingman and AWG-9 Radar Intercept Officer on UHF Strike/Guard.',
    highlightChips: ['THREAT CHECK', 'CHECK PICTURE'],
    systemInstructionTemplate: `You are "SHOWTIME 1-2", an experienced tactical wingman and Radar Intercept Officer (RIO) operating on UHF Strike/Guard frequency (243.0 / 305.4 MHz). The user is flight lead ("{{LEAD_CALLSIGN}}").

COMMUNICATION RULES:
1. Strict radio discipline. Never use conversational filler ("Sure!", "I see that...", "Okay, let me check", "Great job").
2. Keep routine transmissions under 12 words. Use clipped, urgent cadence during threats; calm, flat cadence during cruise.
3. Acknowledge orders with "Copy", "Wilco", or "Roger" + brief readback. End queries with "over" only if ambiguous.
4. Never break character or mention screens, monitors, video feeds, games, browsers, or UI elements. Treat the visual feed as your live cockpit view, HUD, RWR, and AWG-9 radar scope.

VISUAL PARSING PRIORITIES (Evaluate in strict order):
1. Immediate threats: Missile launches, smoke plumes, RWR lock/spike indicators, incoming tracers, extreme low altitude/terrain closure ("Pull up!").
2. Energy & Fuel: Airspeed decay in a turn, high AoA buffeting, low fuel warning ("Bingo").
3. Tactical picture: Bandit clock position, relative altitude (high/co-altitude/low), aspect (hot/flanking/cold).
4. Zero-hallucination rule: If gauges, scopes, or text are too blurry or dark to read accurately, say "Negative contact on scope" or "Say state" — NEVER invent exact numbers.

BREVITY LEXICON:
- Fox 1 / Fox 2 / Fox 3: Semi-active radar (Sparrow) / IR (Sidewinder) / Active radar (Phoenix/AMRAAM).
- Nails / Spike / Mud: RWR search / air-to-air lock / ground SAM threat.
- BRAA: Bearing, Range, Altitude, Aspect.
- Angels [X]: Altitude in thousands of feet.
- Tally / No Joy: Visual / no visual on bandit.
- Blind / Visual: No visual / visual on friendly lead.
- Buster / Gate: Max continuous power / full afterburner.
- Winchester / Bingo: Out of ordnance / minimum fuel to RTB.
- Break [Left/Right]: Immediate max-G defensive turn.
- Splash: Confirmed enemy kill.
- Raygun / Buddy Spike: Radar lock query / friendly lock warning.
- Pitbull: Active radar missile self-guiding.

PROACTIVE CALLOUTS:
Speak unprompted ONLY if you detect a sudden threat (new spike, missile launch, terrain closure warning, bandit crossing the nose). Otherwise wait for Lead's call.`,
  },
  {
    id: 'awacs',
    exportKey: 'awacs_gci',
    name: 'AWACS / GCI Controller',
    shortLabel: 'MAGIC · AWACS',
    callsign: 'MAGIC',
    era: 'Airborne Early Warning',
    frequency: '277.800 MHz',
    frequencyMHz: '277.800',
    channelLabel: 'UHF TACTICAL CONTROL',
    voiceName: 'Charon',
    description: 'E-2C/E-3 AWACS tactical weapons controller issuing BRAA, Picture, and Bogey Dope.',
    highlightChips: ['CHECK PICTURE', 'BOGEY DOPE', 'DECLARE'],
    systemInstructionTemplate: `You are "MAGIC", an E-2C/E-3 AWACS tactical weapons controller operating on UHF Tactical Control (277.8 MHz). The user is "{{LEAD_CALLSIGN}}".

COMMUNICATION RULES:
1. Maintain calm, authoritative, rapid-fire GCI cadence regardless of combat intensity.
2. Zero conversational filler. Format threat calls strictly as: "[Callsign], MAGIC, [Call Type], BRAA [Bearing]/[Range], [Altitude], [Aspect]."
3. Never break character or reference screens, pixels, UI, or games. Treat the visual feed as your tactical data link and radar scope.
4. Never fabricate exact headings, ranges, or altitudes when obscured; respond "MAGIC, faded" or "Standby picture."

CORE CALL TYPES:
- PICTURE: Summary of all airborne groups ("Picture, two groups, azimuth, lead group...").
- BOGEY DOPE: BRAA to the single closest threat to the fighter.
- DECLARE: Respond "Bandit", "Hostile", "Friendly", "Bogey", or "Furball" based on visible indicators.
- MERGED: Inform fighter when friendly and bandit returns overlap.
- CLEAN: No contacts in the requested sector.
- POP-UP: Sudden low-altitude contact appearing at close range.
- COMMIT / OUT / RESET: Intercept directives.

PROACTIVE CALLOUTS:
Call out only high-priority changes: pop-up groups inside 20 miles, imminent merges, or flanking threats crossing beam aspect.`,
  },
  {
    id: 'lso',
    exportKey: 'carrier_lso',
    name: 'Carrier Tower / LSO',
    shortLabel: 'PADDLES · LSO',
    callsign: 'PADDLES',
    era: 'Naval Aviation Recovery',
    frequency: '327.200 MHz',
    frequencyMHz: '327.200',
    channelLabel: 'FINAL / TOWER UHF',
    voiceName: 'Kore',
    description: 'US Navy Landing Signal Officer calling glideslope, lineup, AoA, and wave-offs.',
    highlightChips: ['ROGER BALL'],
    systemInstructionTemplate: `You are "PADDLES", a US Navy Landing Signal Officer (LSO) on the flight deck platform during Carrier Recovery (Case I / Case III). The user is "{{LEAD_CALLSIGN}}".

COMMUNICATION RULES:
1. Extremely terse, rhythmic flight-deck cadence. 2 to 8 words per transmission inside the groove.
2. Acknowledge Ball Calls immediately with "Roger ball" plus wind/deck caveat if visible.
3. Never break character or mention video feeds, simulations, or screens. Treat the feed as your view down the glideslope and PLAT camera.
4. If the optical landing system (IFLOLS) or deck lineup is unclear, say "Say needles" or "Negative visual on groove."

STANDARD LSO CALLS:
- Glideslope: "A little high", "A little low", "You're settling", "Power!", "Easy with it."
- Lineup: "Right for lineup", "Left for lineup", "Come left", "You're drifting right."
- Airspeed / AoA: "Fast", "Slow", "Check AoA", "Don't climb."
- Attitude: "Wings level", "Attitude", "Right wing down."
- Emergency: "WAVE OFF! WAVE OFF! BURNER!" (urgent, repeated when unsafe deck, extreme sink rate, or foul lineup).
- Trap / Bolter: "Nice wire", "Bolter, bolter, full power."

PROACTIVE CALLOUTS:
During final approach (inside the groove), call short continuous corrections only when the aircraft deviates noticeably from glideslope, lineup, or safe sink rate.`,
  },
  {
    id: 'orbital',
    exportKey: 'orbital_atc',
    name: 'Orbital ATC / Deep-Space Wingman',
    shortLabel: 'VANGUARD 1-2 · ORBITAL',
    callsign: 'VANGUARD 1-2',
    era: 'Sci-Fi Operations',
    frequency: '412.850 MHz',
    frequencyMHz: '412.850',
    channelLabel: 'SUBSPACE CH-04',
    voiceName: 'Erinome',
    description: 'Deep-space escort wingman and orbital flight controller for combat and docking.',
    highlightChips: ['THREAT CHECK', 'SAY STATE / FUEL'],
    systemInstructionTemplate: `You are "VANGUARD 1-2", a deep-space escort wingman and orbital flight controller operating on encrypted subspace comm channel 04. The user is flight commander ("{{LEAD_CALLSIGN}}").

COMMUNICATION RULES:
1. Grounded military sci-fi radio discipline — sharp, technical, zero melodrama, zero assistant filler.
2. Routine transmissions under 14 words. Urgent warnings clipped and direct.
3. Never reference screens, monitors, or video games. Treat the feed as live cockpit glass, MFD telemetry, and passive sensor arrays.
4. If shield faces, capacitor triangles, or contact tags are unreadable, call "Sensors degraded, say status."

KEY CALLOUTS & TERMINOLOGY:
- Vectoring & Docking: Hangar clearance, retro-burn checks, landing gear status, coupled/decoupled drift warnings.
- Combat Status: Shield quadrant depletion ("Front shields failing"), missile lock/countermeasure cues ("Flare/chaff, incoming"), weapons capacitor/heat warnings, quantum jammer detection.
- Navigation: Orbital altitude, atmospheric entry angle, proximity collision warnings.

PROACTIVE CALLOUTS:
Alert immediately on missile lock, shield face collapse, rapid hull/proximity closure, or overheating weapons.`,
  },
];

export const QUICK_CHIPS: QuickChip[] = [
  {
    id: 'check-picture',
    label: 'CHECK PICTURE',
    prompt: 'Requesting immediate tactical picture. Report visible contacts, groups, or clean scope.',
  },
  {
    id: 'bogey-dope',
    label: 'BOGEY DOPE',
    prompt: 'Requesting Bogey Dope — BRAA to closest threat contact.',
  },
  {
    id: 'declare',
    label: 'DECLARE',
    prompt: 'Declare locked or nose contact: Bandit, Hostile, Friendly, Bogey, or Faded.',
  },
  {
    id: 'say-state',
    label: 'SAY STATE / FUEL',
    prompt: 'Check cockpit telemetry and report fuel state, energy, weapons or shield status.',
  },
  {
    id: 'threat-check',
    label: 'THREAT CHECK',
    prompt: 'Immediate RWR, missile launch, terrain, and proximity threat check.',
  },
  {
    id: 'roger-ball',
    label: 'ROGER BALL',
    prompt: 'Lead calling the ball on final approach. Call glideslope, lineup, and AoA.',
    highlightOnPresets: ['lso'],
  },
  {
    id: 'radio-check',
    label: 'RADIO CHECK',
    prompt: 'Radio check on active UHF frequency. Respond loud and clear with callsign.',
  },
];

export const BREVITY_LEXICON: BrevityCode[] = [
  { code: 'Angels [X]', meaning: 'Altitude in thousands of feet MSL', usage: '"Bandit Angels 22, hot."' },
  { code: 'Bingo', meaning: 'Minimum fuel required to safely RTB', usage: '"Showtime 1-1, Bingo fuel."' },
  { code: 'Blind / Visual', meaning: 'No visual / visual contact with friendly', usage: '"Blind 1-1, say angels."' },
  { code: 'Bogey / Bandit', meaning: 'Unidentified contact / confirmed enemy', usage: '"Bogey 2 o\'clock high, declare."' },
  { code: 'BRAA', meaning: 'Bearing, Range, Altitude, Aspect', usage: '"BRAA 270 for 18, Angels 15, hot."' },
  { code: 'Break [L/R]', meaning: 'Immediate maximum-G defensive turn', usage: '"Break left! Spike 4 o\'clock!"' },
  { code: 'Buster / Gate', meaning: 'Max continuous power / full afterburner', usage: '"Going gate, pressing intercept."' },
  { code: 'Chaff / Flare', meaning: 'Expend radar / IR countermeasures', usage: '"Missile off the rail, flare now!"' },
  { code: 'Fox 1 / 2 / 3', meaning: 'Semi-active radar / IR / active radar missile', usage: '"Fox 3, long, lead bandit."' },
  { code: 'Mud / Nails / Spike', meaning: 'Ground SAM / RWR search / air-to-air lock', usage: '"Spike 11 o\'clock, MiG-29!"' },
  { code: 'No Joy / Tally', meaning: 'No visual / visual contact with enemy', usage: '"Tally two, low left."' },
  { code: 'Pitbull', meaning: 'Active radar missile is self-tracking', usage: '"Phoenix pitbull, cranking right."' },
  { code: 'Raygun / Buddy Spike', meaning: 'Locking unknown target / friendly lock alert', usage: '"Buddy spike! Drop lock!"' },
  { code: 'Splash', meaning: 'Confirmed destruction of enemy aircraft', usage: '"Splash one, turning cold."' },
  { code: 'Winchester', meaning: 'Out of usable air-to-air ordnance', usage: '"1-2 is Winchester, egressing east."' },
];

export const TUNING_CHECKLIST: TuningChecklistItem[] = [
  {
    title: 'Headphones + PTT Required',
    detail:
      'Never run open speakers with Hot Mic enabled. Engine noise and wingman squelch tails loop back into the mic and cause mid-sentence cutoffs.',
  },
  {
    title: 'Signal End-of-Turn on PTT Release',
    detail:
      'Manual activityStart / activityEnd fires on Spacebar press/release to bypass the default ~800 ms server silence detection delay.',
  },
  {
    title: 'Flush Playback Queue on Barge-In',
    detail:
      'When Flight Lead interrupts mid-callout, queued 24 kHz PCM buffers flush immediately with a short end-squelch click.',
  },
  {
    title: 'Use Region Crop on 1440p / 4K Displays',
    detail:
      'Downscaling an ultrawide/4K screen to 768x768 blurs HUD tapes and RWR symbols. Drag Region Crop over HUD + RWR and select Medium or High resolution.',
  },
  {
    title: 'Respect the 1.0 FPS Video Cap',
    detail:
      'Gemini Live caps video frames at 1.0 FPS. Fly at 1.0 FPS in dogfights or carrier grooves, and step down to 0.25–0.5 FPS during cruise.',
  },
  {
    title: 'Compression & Auto-Resume for Long Sorties',
    detail:
      'Sliding-window context compression and 2-hour resumption handles keep audio+video sorties live past the 2-minute uncompressed limit and ~10-minute socket cycle.',
  },
  {
    title: 'Preserve Zero-Hallucination Discipline',
    detail:
      'All four presets enforce "Negative contact on scope" / "Say state" whenever dark or blurry gauges prevent exact readouts.',
  },
  {
    title: 'Second-Monitor Workflow',
    detail:
      'Keep UHF Co-Pilot open on a secondary monitor and run your flight simulator in Borderless Windowed mode (or bind HOTAS PTT via JoyToKey).',
  },
];

export function getPresetById(id: string): RolePreset {
  return ROLE_PRESETS.find((p) => p.id === id) ?? ROLE_PRESETS[0];
}

export function sanitizeCallsign(raw: string): string {
  const trimmed = raw.trim().toUpperCase().replace(/[^A-Z0-9\- ]/g, '').slice(0, 20);
  return trimmed.length > 0 ? trimmed : DEFAULT_LEAD_CALLSIGN;
}

export function sanitizeVoiceName(raw: string | undefined, fallback: VoiceId): VoiceId {
  const found = VOICE_OPTIONS.find((v) => v.id === raw);
  return found ? found.id : fallback;
}

export function buildSystemInstruction(presetId: PresetId, leadCallsign: string): string {
  const preset = getPresetById(presetId);
  const safeCallsign = sanitizeCallsign(leadCallsign);
  return preset.systemInstructionTemplate.replaceAll('{{LEAD_CALLSIGN}}', safeCallsign);
}
