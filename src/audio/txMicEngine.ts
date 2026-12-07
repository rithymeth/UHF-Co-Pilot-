import { computeRmsLevel, downsampleFloat32, float32ToPcm16Base64 } from '../utils/pcm';

export interface TxMicCallbacks {
  onPcmChunk: (base64Pcm16k: string) => void;
  onHotMicGateChange?: (open: boolean) => void;
  onError?: (message: string) => void;
}

/**
 * Captures mono 16kHz PCM audio from the user's microphone.
 * Audio is only forwarded when PTT is actively held OR Hot Mic is enabled and RMS exceeds noise gate.
 */
export class TxMicEngine {
  private audioCtx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private pttActive = false;
  private hotMicEnabled = false;
  private noiseGateThreshold = 0.025;
  private hotMicGateOpen = false;
  private hotMicHoldCounter = 0;

  private callbacks: TxMicCallbacks;

  constructor(callbacks: TxMicCallbacks) {
    this.callbacks = callbacks;
  }

  public async start(): Promise<void> {
    if (this.stream) {
      if (this.audioCtx?.state === 'suspended') {
        await this.audioCtx.resume();
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone API unavailable in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate: 16000 });
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.72;

    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const muteGain = ctx.createGain();
    muteGain.gain.value = 0;

    processor.onaudioprocess = (event) => {
      const channelData = event.inputBuffer.getChannelData(0);
      const rms = computeRmsLevel(channelData);

      let shouldTransmit = this.pttActive;

      if (!shouldTransmit && this.hotMicEnabled) {
        if (rms >= this.noiseGateThreshold) {
          this.hotMicHoldCounter = 6; // hold gate ~750ms after speech dips
        } else if (this.hotMicHoldCounter > 0) {
          this.hotMicHoldCounter--;
        }
        const gateOpen = this.hotMicHoldCounter > 0;
        if (gateOpen !== this.hotMicGateOpen) {
          this.hotMicGateOpen = gateOpen;
          this.callbacks.onHotMicGateChange?.(gateOpen);
        }
        shouldTransmit = gateOpen;
      } else if (this.hotMicGateOpen) {
        this.hotMicGateOpen = false;
        this.hotMicHoldCounter = 0;
        this.callbacks.onHotMicGateChange?.(false);
      }

      if (!shouldTransmit) return;

      const pcm16k = downsampleFloat32(channelData, ctx.sampleRate, 16000);
      const base64 = float32ToPcm16Base64(pcm16k);
      this.callbacks.onPcmChunk(base64);
    };

    source.connect(analyser);
    analyser.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(ctx.destination);

    this.stream = stream;
    this.audioCtx = ctx;
    this.sourceNode = source;
    this.analyser = analyser;
    this.processorNode = processor;
    this.muteGain = muteGain;
  }

  public setPttActive(active: boolean): void {
    this.pttActive = active;
  }

  public setHotMic(enabled: boolean, threshold?: number): void {
    this.hotMicEnabled = enabled;
    if (threshold !== undefined) {
      this.noiseGateThreshold = Math.max(0.005, Math.min(0.2, threshold));
    }
    if (!enabled && this.hotMicGateOpen) {
      this.hotMicGateOpen = false;
      this.hotMicHoldCounter = 0;
      this.callbacks.onHotMicGateChange?.(false);
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public isRunning(): boolean {
    return this.stream !== null;
  }

  public stop(): void {
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;
      this.processorNode.disconnect();
      this.processorNode = null;
    }
    this.sourceNode?.disconnect();
    this.sourceNode = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.muteGain?.disconnect();
    this.muteGain = null;

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
    this.pttActive = false;
    this.hotMicGateOpen = false;
    this.hotMicHoldCounter = 0;
  }
}
