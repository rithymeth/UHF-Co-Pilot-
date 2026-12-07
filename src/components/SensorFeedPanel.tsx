import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crop, Monitor, MonitorOff, RotateCcw, Crosshair } from 'lucide-react';
import {
  computeOutputFrameDimensions,
  normalizeCropBox,
  type MediaResolutionOption,
  type NormalizedCropRect,
} from '../utils/frameMath';

import type { RolePreset } from '../data/presets';

export type FpsOption = 0.25 | 0.5 | 1;

interface SensorFeedPanelProps {
  fps: FpsOption;
  onFpsChange: (fps: FpsOption) => void;
  mediaResolution: MediaResolutionOption;
  onMediaResolutionChange: (res: MediaResolutionOption) => void;
  crop: NormalizedCropRect | null;
  onCropChange: (crop: NormalizedCropRect | null) => void;
  isLiveConnected: boolean;
  theme: 'green' | 'amber';
  preset: RolePreset;
  onFrameCaptured: (base64Jpeg: string) => void;
  onSystemMessage: (msg: string, kind?: 'status' | 'error') => void;
}

const PATTERN_WIDTH = 1280;
const PATTERN_HEIGHT = 720;

function drawHudCalibrationPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  isAmber: boolean
): void {
  const accent = isAmber ? '#FFB000' : '#00FF66';
  const dim = isAmber ? 'rgba(255, 176, 0, 0.35)' : 'rgba(0, 255, 102, 0.35)';
  const faint = isAmber ? 'rgba(255, 176, 0, 0.12)' : 'rgba(0, 255, 102, 0.12)';

  ctx.fillStyle = isAmber ? '#100B04' : '#041008';
  ctx.fillRect(0, 0, w, h);

  // Horizon & flight deck synthetic sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, isAmber ? '#171005' : '#06190D');
  grad.addColorStop(0.54, isAmber ? '#1E1508' : '#0A2414');
  grad.addColorStop(0.55, isAmber ? '#0C0803' : '#030C06');
  grad.addColorStop(1, isAmber ? '#080502' : '#020804');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle background grid
  ctx.strokeStyle = faint;
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Center HUD Pitch Ladder & Heading Tape
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = 2;
  ctx.font = '600 18px "JetBrains Mono", monospace';

  // Heading tape top
  const hdgY = 72;
  ctx.beginPath();
  ctx.moveTo(w * 0.32, hdgY);
  ctx.lineTo(w * 0.68, hdgY);
  ctx.stroke();
  const headings = ['260', '270', '280', '290', '300'];
  headings.forEach((hdg, idx) => {
    const x = w * 0.36 + idx * (w * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, hdgY);
    ctx.lineTo(x, hdgY - 12);
    ctx.stroke();
    ctx.fillText(hdg, x - 16, hdgY - 20);
  });

  // Airspeed tape (left HUD)
  ctx.strokeRect(w * 0.24, h * 0.34, 92, 38);
  ctx.fillText('420 KT', w * 0.24 + 10, h * 0.34 + 26);
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText('M 0.84', w * 0.24 + 14, h * 0.34 + 62);
  ctx.fillText('AOA 4.2', w * 0.24 + 10, h * 0.34 + 84);

  // Altitude tape (right HUD)
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.strokeRect(w * 0.69, h * 0.34, 108, 38);
  ctx.fillText('18,400', w * 0.69 + 14, h * 0.34 + 26);
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText('ANGELS 18', w * 0.69 + 12, h * 0.34 + 62);
  ctx.fillText('FUEL 9.4K', w * 0.69 + 12, h * 0.34 + 84);

  // Pitch ladder
  const cx = w * 0.5;
  const cy = h * 0.48;
  for (let p = -2; p <= 2; p++) {
    const py = cy + p * 46;
    const span = p === 0 ? 115 : 68;
    ctx.beginPath();
    ctx.moveTo(cx - span, py);
    ctx.lineTo(cx - 26, py);
    ctx.moveTo(cx + 26, py);
    ctx.lineTo(cx + span, py);
    ctx.stroke();
  }

  // Velocity vector + moving bandit target diamond
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.stroke();
  const bx = cx + Math.sin(t * 0.7) * 90 + 48;
  const by = cy - 42 + Math.cos(t * 0.5) * 18;
  ctx.strokeStyle = '#FF5454';
  ctx.beginPath();
  ctx.moveTo(bx, by - 14);
  ctx.lineTo(bx + 14, by);
  ctx.lineTo(bx, by + 14);
  ctx.lineTo(bx - 14, by);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#FF5454';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('TD 14.2 NM', bx + 20, by + 5);

  // Bottom-Left RWR Scope
  const rwrX = 165;
  const rwrY = h - 135;
  const rwrR = 92;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(rwrX, rwrY, rwrR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = dim;
  ctx.beginPath();
  ctx.arc(rwrX, rwrY, rwrR * 0.5, 0, Math.PI * 2);
  ctx.moveTo(rwrX - rwrR, rwrY);
  ctx.lineTo(rwrX + rwrR, rwrY);
  ctx.moveTo(rwrX, rwrY - rwrR);
  ctx.lineTo(rwrX, rwrY + rwrR);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText('RWR', rwrX - 15, rwrY - rwrR - 10);
  ctx.fillText('29', rwrX + 34, rwrY - 38);

  // Bottom-Right AWG-9 Radar Scope
  const radX = w - 280;
  const radY = h - 225;
  const radW = 220;
  const radH = 180;
  ctx.strokeStyle = accent;
  ctx.strokeRect(radX, radY, radW, radH);
  ctx.strokeStyle = dim;
  for (let i = 1; i <= 3; i++) {
    const gy = radY + (radH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(radX, gy);
    ctx.lineTo(radX + radW, gy);
    ctx.stroke();
  }
  const sweepX = radX + ((t * 60) % radW);
  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.moveTo(sweepX, radY);
  ctx.lineTo(sweepX, radY + radH);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillText('AWG-9 · TWS 50NM', radX + 8, radY - 8);
  ctx.fillRect(radX + 128, radY + 62, 10, 10);
  ctx.fillText('18H', radX + 144, radY + 72);

  // Label banner bottom center
  ctx.fillStyle = dim;
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('CALIBRATION TEST PATTERN · DRAG CROP OVER HUD / RWR / RADAR', cx - 265, h - 22);
}

export const SensorFeedPanel: React.FC<SensorFeedPanelProps> = ({
  fps,
  onFpsChange,
  mediaResolution,
  onMediaResolutionChange,
  crop,
  onCropChange,
  isLiveConnected,
  theme,
  preset,
  onFrameCaptured,
  onSystemMessage,
}) => {
  const [isScreenActive, setIsScreenActive] = useState(false);
  const [isPatternActive, setIsPatternActive] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number }>({
    w: PATTERN_WIDTH,
    h: PATTERN_HEIGHT,
  });
  const [framesSent, setFramesSent] = useState(0);
  const [dragBox, setDragBox] = useState<NormalizedCropRect | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const patternCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  const onFrameCapturedRef = useRef(onFrameCaptured);
  const cropRef = useRef(crop);
  const isLiveRef = useRef(isLiveConnected);

  useEffect(() => {
    onFrameCapturedRef.current = onFrameCaptured;
  }, [onFrameCaptured]);

  useEffect(() => {
    cropRef.current = crop;
  }, [crop]);

  useEffect(() => {
    isLiveRef.current = isLiveConnected;
  }, [isLiveConnected]);

  const activeFeed = isScreenActive || isPatternActive;

  const stopScreenCapture = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsScreenActive(false);
  }, []);

  const startScreenCapture = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onSystemMessage('Screen capture API is unavailable in this browser.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 15, max: 30 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setIsPatternActive(false);
      setIsScreenActive(true);

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopScreenCapture();
          onSystemMessage('Visual sensor feed ended by user.', 'status');
        };
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        if (videoRef.current.videoWidth && videoRef.current.videoHeight) {
          setSourceDims({
            w: videoRef.current.videoWidth,
            h: videoRef.current.videoHeight,
          });
        }
      }
      onSystemMessage('Visual sensor feed locked. Streaming cockpit frames to co-pilot.', 'status');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Screen capture permission denied.';
      onSystemMessage(`Screen capture canceled: ${msg}`, 'error');
    }
  }, [onSystemMessage, stopScreenCapture]);

  useEffect(() => {
    return () => {
      stopScreenCapture();
    };
  }, [stopScreenCapture]);

  // Animate local calibration pattern when enabled
  useEffect(() => {
    if (!isPatternActive) return;
    setSourceDims({ w: PATTERN_WIDTH, h: PATTERN_HEIGHT });
    const canvas = patternCanvasRef.current;
    if (!canvas) return;
    canvas.width = PATTERN_WIDTH;
    canvas.height = PATTERN_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const elapsed = (now - start) / 1000;
      drawHudCalibrationPattern(ctx, PATTERN_WIDTH, PATTERN_HEIGHT, elapsed, theme === 'amber');
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPatternActive, theme]);

  // Frame sampling pipeline at configurable 0.5 / 1.0 / 2.0 FPS
  useEffect(() => {
    if (!activeFeed || !isLiveConnected) return;

    if (!exportCanvasRef.current) {
      exportCanvasRef.current = document.createElement('canvas');
    }
    const offscreen = exportCanvasRef.current;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    const sampleOnce = () => {
      if (!isLiveRef.current) return;

      let sourceEl: HTMLVideoElement | HTMLCanvasElement | null = null;
      let natW = 0;
      let natH = 0;

      if (isScreenActive && videoRef.current && videoRef.current.readyState >= 2) {
        sourceEl = videoRef.current;
        natW = videoRef.current.videoWidth;
        natH = videoRef.current.videoHeight;
      } else if (isPatternActive && patternCanvasRef.current) {
        sourceEl = patternCanvasRef.current;
        natW = patternCanvasRef.current.width;
        natH = patternCanvasRef.current.height;
      }

      if (!sourceEl || natW <= 0 || natH <= 0) return;

      const dims = computeOutputFrameDimensions(natW, natH, cropRef.current);
      if (offscreen.width !== dims.outputWidth || offscreen.height !== dims.outputHeight) {
        offscreen.width = dims.outputWidth;
        offscreen.height = dims.outputHeight;
      }

      ctx.drawImage(
        sourceEl,
        dims.sourceX,
        dims.sourceY,
        dims.sourceWidth,
        dims.sourceHeight,
        0,
        0,
        dims.outputWidth,
        dims.outputHeight
      );

      const dataUrl = offscreen.toDataURL('image/jpeg', 0.75);
      const base64 = dataUrl.split(',')[1];
      if (base64) {
        onFrameCapturedRef.current(base64);
        setFramesSent((n) => n + 1);
      }
    };

    const intervalMs = Math.round(1000 / fps);
    sampleOnce();
    const timer = window.setInterval(sampleOnce, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeFeed, fps, isLiveConnected, isPatternActive, isScreenActive]);

  const effectiveCrop = dragBox ?? crop;
  const outputInfo = useMemo(
    () => computeOutputFrameDimensions(sourceDims.w, sourceDims.h, effectiveCrop),
    [sourceDims.w, sourceDims.h, effectiveCrop]
  );

  const getRelativePoint = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropMode || !activeFeed) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e.clientX, e.clientY);
    dragOriginRef.current = pt;
    setDragBox({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current || !cropMode) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    const origin = dragOriginRef.current;
    setDragBox({
      x: Math.min(origin.x, pt.x),
      y: Math.min(origin.y, pt.y),
      width: Math.abs(pt.x - origin.x),
      height: Math.abs(pt.y - origin.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    const origin = dragOriginRef.current;
    dragOriginRef.current = null;
    setDragBox(null);
    const normalized = normalizeCropBox(origin.x, origin.y, pt.x, pt.y);
    if (normalized) {
      onCropChange(normalized);
      onSystemMessage(
        `Sensor ROI crop locked (${Math.round(normalized.width * 100)}% × ${Math.round(
          normalized.height * 100
        )}%).`,
        'status'
      );
    }
  };

  const togglePattern = () => {
    if (isPatternActive) {
      setIsPatternActive(false);
    } else {
      stopScreenCapture();
      setIsPatternActive(true);
    }
  };

  return (
    <section
      className="tactical-panel flex-1 flex flex-col p-4 gap-3.5 min-h-0"
      aria-label="Visual Sensor Feed and Crop Controls"
    >
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: 'var(--border-panel)' }}>
        <div className="flex items-center gap-2 min-w-0">
          <Crosshair className="w-4 h-4 shrink-0" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
          <h2 className="font-display text-sm font-bold tracking-[0.12em] uppercase truncate" style={{ color: 'var(--phosphor)' }}>
            Visual Sensor Feed
          </h2>
        </div>
        <span className="text-[11px] font-mono-tabular whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
          {isScreenActive ? 'LIVE CAPTURE' : isPatternActive ? 'TEST PATTERN' : 'STANDBY'}
        </span>
      </div>

      {/* Sensor Viewport with Interactive Region Crop Overlay */}
      <div
        ref={stageRef}
        data-testid="sensor-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`relative w-full aspect-video border overflow-hidden select-none ${
          cropMode && activeFeed ? 'cursor-crosshair' : ''
        }`}
        style={{
          backgroundColor: 'var(--bg-inset)',
          borderColor: cropMode ? 'var(--phosphor)' : 'var(--border-strong)',
        }}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth && v.videoHeight) {
              setSourceDims({ w: v.videoWidth, h: v.videoHeight });
            }
          }}
          className={`w-full h-full object-contain ${isScreenActive ? 'block' : 'hidden'}`}
        />

        <canvas
          ref={patternCanvasRef}
          className={`w-full h-full object-contain ${isPatternActive ? 'block' : 'hidden'}`}
        />

        {!activeFeed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center gap-3">
            <div
              className="w-14 h-14 border flex items-center justify-center"
              style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-panel)' }}
            >
              <Monitor className="w-6 h-6" style={{ color: 'var(--phosphor)' }} aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-xs">
              <p className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--text-primary)' }}>
                No Cockpit Display Locked
              </p>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Share your flight simulator window so {preset.callsign} can read your HUD, RWR, and radar scope in real time.
              </p>
            </div>
          </div>
        )}

        {/* Active Region Crop Overlay */}
        {activeFeed && effectiveCrop && effectiveCrop.width > 0.01 && effectiveCrop.height > 0.01 && (
          <div className="absolute inset-0 pointer-events-none" data-testid="crop-overlay">
            {/* Dimmed exterior masks */}
            <div
              className="absolute left-0 right-0 top-0 bg-black/55"
              style={{ height: `${effectiveCrop.y * 100}%` }}
            />
            <div
              className="absolute left-0 right-0 bottom-0 bg-black/55"
              style={{ height: `${Math.max(0, (1 - (effectiveCrop.y + effectiveCrop.height)) * 100)}%` }}
            />
            <div
              className="absolute left-0 bg-black/55"
              style={{
                top: `${effectiveCrop.y * 100}%`,
                height: `${effectiveCrop.height * 100}%`,
                width: `${effectiveCrop.x * 100}%`,
              }}
            />
            <div
              className="absolute right-0 bg-black/55"
              style={{
                top: `${effectiveCrop.y * 100}%`,
                height: `${effectiveCrop.height * 100}%`,
                width: `${Math.max(0, (1 - (effectiveCrop.x + effectiveCrop.width)) * 100)}%`,
              }}
            />

            {/* Crisp target crop box */}
            <div
              className="absolute border-2"
              style={{
                left: `${effectiveCrop.x * 100}%`,
                top: `${effectiveCrop.y * 100}%`,
                width: `${effectiveCrop.width * 100}%`,
                height: `${effectiveCrop.height * 100}%`,
                borderColor: 'var(--phosphor)',
              }}
            >
              <span
                className="absolute px-1.5 py-0.5 text-[10px] font-mono-tabular font-semibold tracking-wider whitespace-nowrap"
                style={{
                  top: effectiveCrop.y < 0.14 ? '4px' : '-20px',
                  left: effectiveCrop.y < 0.14 ? '4px' : '0px',
                  backgroundColor: 'var(--phosphor)',
                  color: 'var(--text-on-phosphor)',
                }}
              >
                ROI {outputInfo.outputWidth}×{outputInfo.outputHeight}
              </span>
            </div>
          </div>
        )}

        {cropMode && activeFeed && (
          <div
            className="absolute bottom-2 right-2 px-2 py-0.5 text-[10px] font-mono-tabular font-semibold tracking-wider pointer-events-none"
            style={{ backgroundColor: 'rgba(0,0,0,0.82)', color: 'var(--phosphor)', border: '1px solid var(--phosphor)' }}
          >
            DRAG TO SET CROP REGION
          </div>
        )}
      </div>

      {/* Primary Capture Controls */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={isScreenActive ? stopScreenCapture : startScreenCapture}
          className="inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1"
          style={{
            backgroundColor: isScreenActive ? 'var(--alert-soft)' : 'var(--phosphor-soft)',
            borderColor: isScreenActive ? 'var(--alert)' : 'var(--phosphor)',
            color: isScreenActive ? 'var(--alert)' : 'var(--phosphor)',
          }}
        >
          {isScreenActive ? (
            <>
              <MonitorOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Stop Screen</span>
            </>
          ) : (
            <>
              <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Capture Screen</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={togglePattern}
          aria-pressed={isPatternActive}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1"
          style={{
            backgroundColor: isPatternActive ? 'var(--phosphor-soft)' : 'var(--bg-inset)',
            borderColor: isPatternActive ? 'var(--phosphor)' : 'var(--border-strong)',
            color: isPatternActive ? 'var(--phosphor)' : 'var(--text-primary)',
          }}
        >
          <span>{isPatternActive ? 'Hide Pattern' : 'Test Pattern'}</span>
        </button>
      </div>

      {/* FPS Selector (0.25 / 0.5 / 1.0 FPS Live API Cap) */}
      <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-panel)' }}>
        <div className="flex items-center justify-between text-[11px] font-mono-tabular">
          <span className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Frame Sample Rate (Max 1.0)
          </span>
          <span style={{ color: 'var(--text-primary)' }}>{fps} FPS</span>
        </div>
        <div
          className="grid grid-cols-3 border"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
          role="group"
          aria-label="Frame Sample Rate"
        >
          {([0.25, 0.5, 1] as FpsOption[]).map((rate) => {
            const selected = fps === rate;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => onFpsChange(rate)}
                aria-pressed={selected}
                className="py-1.5 text-xs font-mono-tabular font-semibold tracking-wider transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: selected ? 'var(--phosphor)' : 'transparent',
                  color: selected ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
                }}
              >
                {rate === 0.25 ? '0.25 FPS' : `${rate.toFixed(1)} FPS`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Media Resolution & Region Crop Controls */}
      <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border-panel)' }}>
        <div className="flex items-center justify-between text-[11px] font-mono-tabular">
          <span className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Media Resolution
          </span>
          <span className="uppercase" style={{ color: 'var(--phosphor)' }}>
            {mediaResolution}
          </span>
        </div>
        <div
          className="grid grid-cols-3 border"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-inset)' }}
          role="group"
          aria-label="Media Resolution"
        >
          {(['low', 'medium', 'high'] as MediaResolutionOption[]).map((res) => {
            const selected = mediaResolution === res;
            return (
              <button
                key={res}
                type="button"
                onClick={() => onMediaResolutionChange(res)}
                aria-pressed={selected}
                className="py-1 text-[11px] font-mono-tabular font-semibold tracking-wider uppercase transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: selected ? 'var(--phosphor)' : 'transparent',
                  color: selected ? 'var(--text-on-phosphor)' : 'var(--text-muted)',
                }}
              >
                {res}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono-tabular pt-1">
          <span className="uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            HUD / RWR Region Crop
          </span>
          <span style={{ color: crop ? 'var(--phosphor)' : 'var(--text-muted)' }}>
            {crop ? 'CROPPED (≤1024W)' : 'NATIVE (≤768)'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setCropMode((v) => !v)}
            disabled={!activeFeed}
            aria-pressed={cropMode}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: cropMode ? 'var(--phosphor)' : 'var(--bg-inset)',
              borderColor: cropMode ? 'var(--phosphor)' : 'var(--border-strong)',
              color: cropMode ? 'var(--text-on-phosphor)' : 'var(--text-primary)',
            }}
          >
            <Crop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{cropMode ? 'Crop Mode ON' : 'Region Crop'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCropChange(null);
              setCropMode(false);
            }}
            disabled={!crop}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium tracking-wider uppercase border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Reset Full Frame</span>
          </button>
        </div>
      </div>

      {/* Active Role & Outgoing JPEG Telemetry (Clean Unboxed Metadata) */}
      <div
        className="mt-auto pt-3 border-t flex flex-col gap-2 text-[11px] font-mono-tabular"
        style={{ borderColor: 'var(--border-panel)' }}
      >
        <div className="space-y-0.5 pb-2 border-b" style={{ borderColor: 'var(--border-panel)' }}>
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: 'var(--text-muted)' }}>ACTIVE STATION</span>
            <span className="font-semibold" style={{ color: 'var(--phosphor)' }}>
              {preset.callsign} · {preset.channelLabel}
            </span>
          </div>
          <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            {preset.description}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span style={{ color: 'var(--text-muted)' }}>OUTGOING JPEG</span>
          <span
            className="font-semibold"
            style={{ color: 'var(--phosphor)' }}
            data-testid="jpeg-dimensions"
          >
            {activeFeed
              ? `${outputInfo.outputWidth} × ${outputInfo.outputHeight} px · Q75`
              : '768×768 opt · Q75'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span style={{ color: 'var(--text-muted)' }}>FRAMES SENT</span>
          <span style={{ color: 'var(--text-primary)' }}>
            {framesSent.toString().padStart(4, '0')} · {isLiveConnected && activeFeed ? 'TX VIDEO' : 'IDLE'}
          </span>
        </div>
      </div>
    </section>
  );
};
