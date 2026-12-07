import { pcm16Base64ToFloat32 } from '../utils/pcm';

export interface RadioChainNodes {
  input: GainNode;
  output: GainNode;
  analyser: AnalyserNode;
  setGrit: (grit: number) => void;
  setStaticLevel: (level: number) => void;
  setStaticActive: (active: boolean) => void;
  setVolume: (vol: number) => void;
  dispose: () => void;
}

export function makeDistortionCurve(grit: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0, Math.min(1, grit)) * 40;
  const samples = 44100;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createPinkNoiseBuffer(audioCtx: AudioContext, seconds = 3): AudioBuffer {
  const bufferSize = Math.floor(audioCtx.sampleRate * seconds);
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const out = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
    b6 = white * 0.115926;
  }
  return buffer;
}

export function createRadioFilterChain(
  audioCtx: AudioContext,
  initialGrit = 0.45,
  initialStatic = 0.18,
  initialVolume = 0.9
): RadioChainNodes {
  const input = audioCtx.createGain();

  // Aviation UHF voice band (320 Hz - 2800 Hz)
  const highpass = audioCtx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 320;
  highpass.Q.value = 0.8;

  const lowpass = audioCtx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 2800;
  lowpass.Q.value = 1.2;

  // Headset speaker soft-clipping saturation
  const shaper = audioCtx.createWaveShaper();
  shaper.curve = makeDistortionCurve(initialGrit);
  shaper.oversample = '2x';

  // Hard compressor so urgent callouts stay loud and flat
  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 6;
  compressor.ratio.value = 12;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.12;

  // Gated pink-noise static bed
  const noiseSource = audioCtx.createBufferSource();
  noiseSource.buffer = createPinkNoiseBuffer(audioCtx, 4);
  noiseSource.loop = true;

  const noiseFilter = audioCtx.createBiquadFilter();
  noiseFilter.type = 'bandpass';
  noiseFilter.frequency.value = 1400;
  noiseFilter.Q.value = 0.7;

  const noiseGain = audioCtx.createGain();
  noiseGain.gain.value = 0;

  let targetStatic = Math.max(0, Math.min(1, initialStatic)) * 0.4;
  let staticActive = false;

  const output = audioCtx.createGain();
  output.gain.value = Math.max(0, Math.min(1.5, initialVolume));

  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.72;

  // Wire voice path
  input.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(shaper);
  shaper.connect(compressor);
  compressor.connect(output);

  // Wire static bed
  noiseSource.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(output);
  noiseSource.start();

  // Tap analyser + speakers
  output.connect(analyser);
  analyser.connect(audioCtx.destination);

  return {
    input,
    output,
    analyser,
    setGrit: (grit: number) => {
      shaper.curve = makeDistortionCurve(grit);
    },
    setStaticLevel: (level: number) => {
      targetStatic = Math.max(0, Math.min(1, level)) * 0.4;
      if (staticActive) {
        const now = audioCtx.currentTime;
        noiseGain.gain.cancelScheduledValues(now);
        noiseGain.gain.setTargetAtTime(targetStatic, now, 0.02);
      }
    },
    setStaticActive: (active: boolean) => {
      staticActive = active;
      const now = audioCtx.currentTime;
      noiseGain.gain.cancelScheduledValues(now);
      noiseGain.gain.setTargetAtTime(active ? targetStatic : 0, now, 0.015);
    },
    setVolume: (vol: number) => {
      output.gain.value = Math.max(0, Math.min(1.5, vol));
    },
    dispose: () => {
      try {
        noiseSource.stop();
      } catch {
        // ignore if already stopped
      }
      input.disconnect();
      noiseSource.disconnect();
      output.disconnect();
      analyser.disconnect();
    },
  };
}

export function playSquelchClick(
  audioCtx: AudioContext,
  isEnd = false,
  volume = 0.25,
  destination?: AudioNode
): void {
  const duration = isEnd ? 0.085 : 0.035;
  const frameCount = Math.max(1, Math.floor(audioCtx.sampleRate * duration));
  const buffer = audioCtx.createBuffer(1, frameCount, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const progress = i / data.length;
    const env = isEnd ? Math.pow(1 - progress, 1.5) : Math.sin(progress * Math.PI);
    data[i] = (Math.random() * 2 - 1) * env * volume;
  }

  const src = audioCtx.createBufferSource();
  src.buffer = buffer;

  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = isEnd ? 1850 : 1100;
  bp.Q.value = 1.4;

  src.connect(bp);
  bp.connect(destination ?? audioCtx.destination);
  src.start();
}

export interface DspSettings {
  grit: number; // 0..1
  staticLevel: number; // 0..1
  volume: number; // 0..1.5
  squelchClicks: boolean;
}

/**
 * Manages a 24kHz Web Audio playback context with gapless PCM chunk scheduling,
 * automatic UHF squelch click gating, and local Radio Check verification tone.
 */
export class UhfRxPlayer {
  private audioCtx: AudioContext | null = null;
  private chain: RadioChainNodes | null = null;
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private isRxOpen = false;
  private squelchCloseTimer: number | null = null;
  private settings: DspSettings;
  private onRxStateChange?: (active: boolean) => void;

  constructor(settings: DspSettings, onRxStateChange?: (active: boolean) => void) {
    this.settings = { ...settings };
    this.onRxStateChange = onRxStateChange;
  }

  public ensureInitialized(): RadioChainNodes {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx({ sampleRate: 24000 });
      this.chain = createRadioFilterChain(
        this.audioCtx,
        this.settings.grit,
        this.settings.staticLevel,
        this.settings.volume
      );
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.chain!;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.chain?.analyser ?? null;
  }

  public updateSettings(partial: Partial<DspSettings>): void {
    this.settings = { ...this.settings, ...partial };
    if (!this.chain) return;
    if (partial.grit !== undefined) this.chain.setGrit(partial.grit);
    if (partial.staticLevel !== undefined) this.chain.setStaticLevel(partial.staticLevel);
    if (partial.volume !== undefined) this.chain.setVolume(partial.volume);
  }

  private openRxChannel(): void {
    if (!this.audioCtx || !this.chain) return;
    if (this.squelchCloseTimer !== null) {
      window.clearTimeout(this.squelchCloseTimer);
      this.squelchCloseTimer = null;
    }
    if (!this.isRxOpen) {
      this.isRxOpen = true;
      if (this.settings.squelchClicks) {
        playSquelchClick(this.audioCtx, false, 0.28 * Math.min(1.2, this.settings.volume), this.chain.output);
      }
      this.chain.setStaticActive(true);
      this.onRxStateChange?.(true);
    }
  }

  private scheduleRxClose(): void {
    if (this.squelchCloseTimer !== null) {
      window.clearTimeout(this.squelchCloseTimer);
    }
    this.squelchCloseTimer = window.setTimeout(() => {
      this.squelchCloseTimer = null;
      if (this.activeSources.size === 0 && this.isRxOpen) {
        this.closeRxChannel(true);
      }
    }, 110);
  }

  private closeRxChannel(playEndClick: boolean): void {
    if (!this.isRxOpen) return;
    this.isRxOpen = false;
    this.chain?.setStaticActive(false);
    if (playEndClick && this.settings.squelchClicks && this.audioCtx && this.chain) {
      playSquelchClick(this.audioCtx, true, 0.28 * Math.min(1.2, this.settings.volume), this.chain.output);
    }
    this.onRxStateChange?.(false);
  }

  public enqueuePcm24k(base64Pcm: string): void {
    const chain = this.ensureInitialized();
    const ctx = this.audioCtx!;
    const float32 = pcm16Base64ToFloat32(base64Pcm);
    if (float32.length === 0) return;

    this.openRxChannel();

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(chain.input);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + buffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.scheduleRxClose();
      }
    };
    source.start(startAt);
  }

  public interrupt(playEndClick = false): void {
    const wasOpen = this.isRxOpen;
    if (this.squelchCloseTimer !== null) {
      window.clearTimeout(this.squelchCloseTimer);
      this.squelchCloseTimer = null;
    }
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped sources
      }
    }
    this.activeSources.clear();
    if (this.audioCtx) {
      this.nextStartTime = this.audioCtx.currentTime;
    }
    this.closeRxChannel(playEndClick && wasOpen);
  }

  /**
   * Local UHF DSP verification sequence (zero API tokens):
   * Plays a squelch break, carrier calibration cadence through the full bandpass/grit/compressor chain,
   * gated pink-noise bed, and squelch tail.
   */
  public playRadioCheckTest(): Promise<void> {
    const chain = this.ensureInitialized();
    const ctx = this.audioCtx!;

    this.openRxChannel();

    const duration = 0.85;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Synthesize a brief military UHF tone check (two-pulse 980Hz / 1320Hz modulated burst)
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      let amp = 0;
      let freq = 980;
      if (t >= 0.06 && t < 0.24) {
        const local = (t - 0.06) / 0.18;
        amp = Math.sin(local * Math.PI) * 0.42;
        freq = 980;
      } else if (t >= 0.32 && t < 0.72) {
        const local = (t - 0.32) / 0.4;
        amp = Math.sin(local * Math.PI) * 0.48;
        freq = 1240 + Math.sin(t * 28) * 90;
      }
      const harmonic = 0.22 * Math.sin(2 * Math.PI * freq * 2 * t);
      data[i] = (Math.sin(2 * Math.PI * freq * t) + harmonic) * amp;
    }

    return new Promise((resolve) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(chain.input);
      this.activeSources.add(source);
      source.onended = () => {
        this.activeSources.delete(source);
        if (this.activeSources.size === 0) {
          this.scheduleRxClose();
        }
        resolve();
      };
      source.start(ctx.currentTime + 0.02);
    });
  }

  public dispose(): void {
    this.interrupt();
    this.chain?.dispose();
    this.chain = null;
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }
}
