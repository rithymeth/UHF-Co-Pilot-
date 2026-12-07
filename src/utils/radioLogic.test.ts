import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ROLE_PRESETS,
  BREVITY_LEXICON,
  QUICK_CHIPS,
  buildSystemInstruction,
  getPresetById,
  sanitizeCallsign,
} from '../data/presets';
import { computeOutputFrameDimensions, normalizeCropBox } from './frameMath';
import { computeRmsLevel, downsampleFloat32, float32ToPcm16Base64, pcm16Base64ToFloat32 } from './pcm';
import { buildMissionLogExport, formatExportFilename, shouldTriggerSpacePtt } from './missionLog';

test('all 4 tactical role presets exist and substitute {{LEAD_CALLSIGN}}', () => {
  assert.equal(ROLE_PRESETS.length, 4);
  for (const preset of ROLE_PRESETS) {
    const prompt = buildSystemInstruction(preset.id, 'viper 2-1');
    assert.ok(prompt.includes('VIPER 2-1'), `Expected substituted callsign in ${preset.id}`);
    assert.ok(!prompt.includes('{{LEAD_CALLSIGN}}'), `Template token remained in ${preset.id}`);
  }
  assert.equal(getPresetById('lso').callsign, 'PADDLES');
  assert.equal(sanitizeCallsign('   '), 'SHOWTIME 1-1');
  assert.equal(BREVITY_LEXICON.length, 15);
  assert.equal(QUICK_CHIPS.length, 7);
});

test('frame crop and resize preserves aspect ratio and enforces max 1024px width', () => {
  const full = computeOutputFrameDimensions(1920, 1080, null);
  assert.equal(full.isCropped, false);
  assert.equal(full.outputWidth, 1024);
  assert.equal(full.outputHeight, 576);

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

  // Tiny accidental drag should be rejected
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

test('mission log export schema and filename format match spec', () => {
  const dt = new Date(2026, 11, 6, 18, 5, 42);
  assert.equal(formatExportFilename(dt), 'uhf-copilot-log-20261206-1805.json');

  const payload = buildMissionLogExport(
    [
      {
        id: '1',
        timestamp: '18:05:42',
        isoTime: dt.toISOString(),
        direction: 'RX',
        callsign: 'SHOWTIME 1-2',
        text: 'Spike 11 o-clock, break left!',
        kind: 'voice',
      },
    ],
    {
      presetId: 'rio',
      presetName: 'Cold War Naval RIO / Wingman',
      wingmanCallsign: 'SHOWTIME 1-2',
      leadCallsign: 'SHOWTIME 1-1',
      frequency: '305.400 MHz',
      theme: 'green',
    },
    {
      fps: 1,
      jpegQuality: 0.75,
      maxFrameWidth: 1024,
      cropRegion: null,
      radioGrit: 0.45,
      staticFloor: 0.18,
      rxVolume: 0.9,
      squelchClicks: true,
      hotMic: false,
      proactiveThreatCallouts: true,
    },
    dt
  );

  assert.equal(payload.schemaVersion, '1.0');
  assert.equal(payload.app, 'UHF CO-PILOT');
  assert.equal(payload.transcript.length, 1);
  assert.equal(payload.transcript[0].callsign, 'SHOWTIME 1-2');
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
