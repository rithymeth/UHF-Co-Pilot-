import React, { useEffect, useRef } from 'react';

interface WaveformScopeProps {
  label: string;
  sublabel: string;
  analyser: AnalyserNode | null;
  active: boolean;
  accentVariant: 'tx' | 'rx';
  theme: 'green' | 'amber';
  testId?: string;
}

export const WaveformScope: React.FC<WaveformScopeProps> = ({
  label,
  sublabel,
  analyser,
  active,
  accentVariant,
  theme,
  testId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(analyser);
  const activeRef = useRef(active);
  const themeRef = useRef(theme);
  const variantRef = useRef(accentVariant);

  useEffect(() => {
    analyserRef.current = analyser;
  }, [analyser]);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    variantRef.current = accentVariant;
  }, [accentVariant]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor(rect.width * dpr));
      const h = Math.max(64, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const midY = h / 2;
      const isAmber = themeRef.current === 'amber';
      const isTx = variantRef.current === 'tx';
      const isActive = activeRef.current;

      const bg = isAmber ? '#0F0A03' : '#050F09';
      const gridColor = isAmber ? 'rgba(255, 176, 0, 0.13)' : 'rgba(0, 255, 102, 0.12)';
      const primaryColor = isTx && isActive
        ? isAmber
          ? '#FF5940'
          : '#FF5454'
        : isAmber
          ? '#FFB000'
          : '#00FF66';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Oscilloscope graticule lines
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      // Center horizontal + quarter divisions
      ctx.moveTo(0, midY);
      ctx.lineTo(w, midY);
      ctx.moveTo(0, h * 0.25);
      ctx.lineTo(w, h * 0.25);
      ctx.moveTo(0, h * 0.75);
      ctx.lineTo(w, h * 0.75);
      // 8 vertical reticle divisions
      for (let i = 1; i < 8; i++) {
        const x = Math.round((w / 8) * i) + 0.5;
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      ctx.stroke();

      const node = analyserRef.current;
      ctx.strokeStyle = isActive ? primaryColor : isAmber ? 'rgba(255, 176, 0, 0.45)' : 'rgba(0, 255, 102, 0.45)';
      ctx.lineWidth = isActive ? 2 : 1.25;
      ctx.beginPath();

      if (node && isActive) {
        const bufLen = node.fftSize;
        const data = new Uint8Array(bufLen);
        node.getByteTimeDomainData(data);

        let energy = 0;
        for (let i = 0; i < bufLen; i++) {
          const norm = (data[i] - 128) / 128;
          energy += Math.abs(norm);
        }
        const avgEnergy = energy / bufLen;

        if (avgEnergy > 0.002) {
          const sliceWidth = w / bufLen;
          for (let i = 0; i < bufLen; i++) {
            const v = (data[i] - 128) / 128;
            const y = midY + v * (h * 0.42);
            const x = i * sliceWidth;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        } else {
          // Carrier active with very low signal — render subtle carrier ripple
          phase += 0.22;
          for (let x = 0; x <= w; x += 4) {
            const t = x / w;
            const ripple =
              Math.sin(t * 28 + phase) * 3.5 + Math.sin(t * 64 - phase * 1.4) * 2;
            const y = midY + ripple;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        }
      } else if (isActive) {
        // Active TX/RX modulation fallback when analyser not yet attached
        phase += 0.26;
        for (let x = 0; x <= w; x += 3) {
          const t = x / w;
          const env = Math.sin(t * Math.PI);
          const wave =
            (Math.sin(t * 24 + phase) * 0.55 +
              Math.sin(t * 53 - phase * 1.7) * 0.35 +
              Math.sin(t * 97 + phase * 2.3) * 0.15) *
            env *
            (h * 0.26);
          const y = midY + wave;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        // Crisp idle baseline with minimal phosphor thermal floor
        phase += 0.04;
        for (let x = 0; x <= w; x += 8) {
          const jitter = Math.sin(x * 0.08 + phase) * 0.6;
          const y = midY + jitter;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }

      ctx.stroke();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[11px] font-mono-tabular">
        <div className="flex items-center gap-2">
          <span className="font-semibold tracking-wider uppercase" style={{ color: 'var(--text-primary)' }}>
            {label}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>· {sublabel}</span>
        </div>
        <span
          className="font-semibold tracking-wider uppercase"
          style={{
            color: active
              ? accentVariant === 'tx'
                ? 'var(--alert)'
                : 'var(--phosphor)'
              : 'var(--text-muted)',
          }}
        >
          {active ? (accentVariant === 'tx' ? 'KEYED' : 'CARRIER') : 'IDLE'}
        </span>
      </div>
      <div
        className="w-full h-[76px] border overflow-hidden"
        style={{
          borderColor: active
            ? accentVariant === 'tx'
              ? 'var(--alert)'
              : 'var(--phosphor)'
            : 'var(--border-strong)',
          backgroundColor: 'var(--bg-inset)',
        }}
      >
        <canvas
          ref={canvasRef}
          data-testid={testId}
          aria-label={`${label} audio waveform visualizer`}
          className="w-full h-full block"
        />
      </div>
    </div>
  );
};
