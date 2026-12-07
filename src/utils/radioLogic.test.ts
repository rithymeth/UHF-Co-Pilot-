import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_PRESETS,
  BREVITY_LEXICON,
  QUICK_CHIPS,
  VOICE_OPTIONS,
  TUNING_CHECKLIST,
  buildSystemInstruction,
  getPresetById,
  sanitizeCallsign,
  sanitizeVoiceName,
} from '../data/presets';
import { computeOutputFrameDimensions, normalizeCropBox } from './frameMath';
import { computeRmsLevel, downsampleFloat32, float32ToPcm16Base64, pcm16Base64ToFloat32 } from './pcm';
import {
  buildMissionLogExport,
  formatElapsedTime,
  formatExportFilename,
  shouldTriggerSpacePtt,
} from './missionLog';

test('all 4 tactical role presets, voices, brevity codes, and tuning checklist exist', () => {
  assert.equal(ROLE_PRESETS.length, 4);
  for (const preset of ROLE_PRESETS) {
    const prompt = buildSystemInstruction(preset.id, 'viper 2-1');
    assert.ok(prompt.includes('VIPER 2-1'), `Expected substituted callsign in ${preset.id}`);
    assert.ok(!prompt.includes('{{LEAD_CALLSIGN}}'), `Template token remained in ${preset.id}`);
    assert.ok(preset.exportKey.length > 0);
    assert.ok(/^\d{3}\.\d{3}$/.test(preset.frequencyMHz));
  }
  assert.equal(getPresetById('lso').callsign, 'PADDLES');
  assert.equal(getPresetById('rio').exportKey, 'cold_war_rio');
  assert.equal(sanitizeCallsign('   '), 'SHOWTIME 1-1');
  assert.equal(sanitizeVoiceName('Erinome', 'Kore'), 'Erinome');
  assert.equal(sanitizeVoiceName('InvalidVoice', 'Kore'), 'Kore');
  assert.equal(VOICE_OPTIONS.length, 6);
  assert.equal(BREVITY_LEXICON.length, 15);
  assert.equal(TUNING_CHECKLIST.length, 8);
  assert.equal(QUICK_CHIPS.length, 7);
});

test('frame sizing enforces 768x768 full-frame native cap and up to 1024px wide when cropped', () => {
  // Full 1920x1080 scales down to fit 768x768 preserving 16:9 aspect ratio
  const full = computeOutputFrameDimensions(1920, 1080, null);
  assert.equal(full.isCropped, false);
  assert.equal(full.outputWidth, 768);
  assert.equal(full.outputHeight, 432);

  // Full 1024x1024 scales cleanly to 768x768
  const sq = computeOutputFrameDimensions(1024, 1024, null);
  assert.equal(sq.outputWidth, 768);
  assert.equal(sq.outputHeight, 768);

  // Cropped region allows up to 1024px wide for HUD/RWR sharpness
  const crop = normalizeCropBox(0.25, 0.25, 0.75, 0.75);
  assert.ok(crop);
  const cropped = computeOutputFrameDimensions(1920, 1080, crop);
  assert.equal(cropped.isCropped, true);
  assert.equal(cropped.sourceX, 480);
  assert.equal(cropped.sourceY, 270);
  assert.equal(cropped.sourceWidth, 960);
  assert.equal(cropped.sourceHeight, 540);
  assert.equal(cropped.outputWidth, 960);
  assert.equal(cropped.outputHeight, 540);

  // Ultra-wide 4K cropped region clamps at 1024px wide
  const cropped4k = computeOutputFrameDimensions(3840, 2160, crop);
  assert.equal(cropped4k.outputWidth, 1024);
  assert.equal(cropped4k.outputHeight, 576);

  // Tiny accidental drag rejected
  assert.equal(normalizeCropBox(0.5, 0.5, 0.51, 0.51), null);
});

test('PCM16 base64 encode/decode roundtrip and downsampling', () => {
  const input = new Float32Array([0, 0.5, -0.5, 0.99, -0.99]);
  const b64 = float32ToPcm16Base64(input);
  const decoded = pcm16Base64ToFloat32(b64);
  assert.equal(decoded.length, input.length);
  for (let i = 0; i < input.length; i++) {
    assert.ok(Math.abs(decoded[i] - input[i]) < 0.001, `Sample ${i} drifted`);
  }

  const down = downsampleFloat32(new Float32Array(480), 48000, 16000);
  assert.equal(down.length, 160);
  assert.ok(computeRmsLevel(new Float32Array([0.5, -0.5, 0.5, -0.5])) > 0.49);
});

test('Section 9 mission log export schema, filename, and elapsed timer match spec', () => {
  const dt = new Date(2026, 11, 6, 18, 5, 42);
  assert.equal(formatExportFilename(dt), 'uhf-copilot-log-20261206-1805.json');
  assert.equal(formatElapsedTime(0), '00:00:00');
  assert.equal(formatElapsedTime(3665), '01:01:05');

  const payload = buildMissionLogExport(
    [
      {
        id: '1',
        timestamp: '18:05:42',
        isoTime: '2026-12-07T02:46:12Z',
        direction: 'TX',
        callsign: 'SHOWTIME 1-1',
        source: 'voice',
        text: 'Showtime 1-2, check picture, anything off our nose?',
      },
      {
        id: '2',
        timestamp: '18:05:44',
        isoTime: '2026-12-07T02:46:14Z',
        direction: 'RX',
        callsign: 'SHOWTIME 1-2',
        source: 'live_api',
        text: 'Showtime 1-2, clean scope right now.',
      },
    ],
    {
      sessionId: 'uuid-test-1234',
      model: 'gemini-4-live',
      startedAt: '2026-12-07T02:45:00Z',
      leadCallsign: 'SHOWTIME 1-1',
      activePreset: 'cold_war_rio',
      frequencyMHz: '305.400',
      frameRateFps: 1.0,
      mediaResolution: 'medium',
      cropRegion: { x: 0.25, y: 0.1, width: 0.5, height: 0.65 },
    }
  );

  assert.equal(payload.sessionId, 'uuid-test-1234');
  assert.equal(payload.model, 'gemini-4-live');
  assert.equal(payload.activePreset, 'cold_war_rio');
  assert.equal(payload.frequencyMHz, '305.400');
  assert.equal(payload.frameRateFps, 1.0);
  assert.equal(payload.mediaResolution, 'medium');
  assert.deepEqual(payload.regionCrop, {
    enabled: true,
    x: 0.25,
    y: 0.1,
    width: 0.5,
    height: 0.65,
  });
  assert.equal(payload.transcript.length, 2);
  assert.equal(payload.transcript[0].sender, 'SHOWTIME 1-1');
  assert.equal(payload.transcript[0].source, 'voice');
  assert.equal(payload.transcript[1].sender, 'SHOWTIME 1-2');
  assert.equal(payload.transcript[1].source, 'live_api');
});

test('Spacebar PTT guard blocks inputs, textareas, selects, and buttons', () => {
  assert.equal(shouldTriggerSpacePtt({ tagName: 'INPUT' }), false);
  assert.equal(shouldTriggerSpacePtt({ tagName: 'TEXTAREA' }), false);
  assert.equal(shouldTriggerSpacePtt({ tagName: 'SELECT' }), false);
  assert.equal(shouldTriggerSpacePtt({ tagName: 'BUTTON' }), false);
  assert.equal(shouldTriggerSpacePtt({ tagName: 'DIV', isContentEditable: true }), false);
  assert.equal(shouldTriggerSpacePtt({ tagName: 'BODY' }), true);
  assert.equal(shouldTriggerSpacePtt(null), true);
});
