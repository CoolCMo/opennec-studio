import { useRef, useEffect, useMemo } from 'react';
import type { NECOutput } from '../types/antenna';

interface PolarPlotProps {
  necOutput: NECOutput | null;
  type: 'azimuth' | 'elevation';
  sliceValue: number;
  groundType: string;
  frequencyMHz: number;
}

function drawAzimuth(ctx: CanvasRenderingContext2D, cx: number, cy: number, maxR: number, data: Array<{ angle: number; gain: number }>, elevDeg: number, template: string) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const rings = [
    { frac: 1.0, label: '0 dB' },
    { frac: 0.78, label: '-3' },
    { frac: 0.52, label: '-10' },
    { frac: 0.26, label: '-20' },
  ];

  rings.forEach((ring, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * ring.frac, 0, Math.PI * 2);
    ctx.strokeStyle = idx === 0 ? '#334155' : '#1e293b';
    ctx.lineWidth = idx === 0 ? 1.2 : 1;
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.fillText(ring.label, cx + 3, cy - maxR * ring.frac + 9);
  });

  for (let deg = 0; deg < 360; deg += 30) {
    const rad = ((deg - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad) * maxR, cy + Math.sin(rad) * maxR);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('0° (Fwd +Z)', cx, cy - maxR - 7);
  ctx.fillText('180°', cx, cy + maxR + 13);
  ctx.textAlign = 'left';
  ctx.fillText('90°', cx + maxR + 6, cy + 3);
  ctx.textAlign = 'right';
  ctx.fillText('270°', cx - maxR - 6, cy + 3);
  ctx.textAlign = 'left';

  const peakVal = Math.max(...data.map(d => Math.pow(10, d.gain / 20)), 1e-6);
  const gainToRadius = (db: number) => {
    const ratio = Math.max(1e-4, Math.pow(10, db / 20) / peakVal);
    const normDb = 20 * Math.log10(ratio);
    const norm = Math.max(0.03, Math.min(1, (normDb + 30) / 30));
    return maxR * norm;
  };

  ctx.beginPath();
  data.forEach((d, i) => {
    const r = gainToRadius(d.gain);
    const ang = ((d.angle - 90) * Math.PI) / 180;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (template === 'vertical') {
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  } else {
    ctx.moveTo(cx - 12, cy);
    ctx.lineTo(cx + 12, cy);
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx, cy + 10);
  }
  ctx.stroke();
}

function drawElevation(ctx: CanvasRenderingContext2D, cx: number, cy: number, maxR: number, data: Array<{ angle: number; gain: number }>, azDeg: number, isGround: boolean) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  const startAng = isGround ? Math.PI : 0;
  const endAng = Math.PI * 2;
  [1.0, 0.78, 0.52, 0.26].forEach((frac, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * frac, startAng, endAng);
    ctx.strokeStyle = idx === 0 ? '#334155' : '#1e293b';
    ctx.lineWidth = idx === 0 ? 1.2 : 1;
    ctx.stroke();
  });

  const spokeStart = isGround ? 0 : -90;
  for (let el = spokeStart; el <= 90; el += 15) {
    const rRight = (-el * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rRight) * maxR, cy + Math.sin(rRight) * maxR);
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    if (el > 0 && el < 90) {
      const rLeft = (-(180 - el) * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(rLeft) * maxR, cy + Math.sin(rLeft) * maxR);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = isGround ? '#22c55e' : '#334155';
  ctx.lineWidth = isGround ? 1.5 : 1;
  ctx.beginPath();
  ctx.moveTo(cx - maxR - 8, cy);
  ctx.lineTo(cx + maxR + 8, cy);
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('90° (Zenith)', cx, cy - maxR - 6);
  ctx.textAlign = 'left';
  ctx.fillText('0° Fwd', cx + maxR - 22, cy + 12);
  ctx.textAlign = 'right';
  ctx.fillText('0° Rear', cx - maxR + 26, cy + 12);
  ctx.textAlign = 'left';

  const peakVal = Math.max(...data.map(d => Math.pow(10, d.gain / 20)), 1e-6);
  const gainToRadius = (db: number) => {
    const ratio = Math.max(1e-4, Math.pow(10, db / 20) / peakVal);
    const normDb = 20 * Math.log10(ratio);
    const norm = Math.max(0.02, Math.min(1, (normDb + 30) / 30));
    return maxR * norm;
  };

  ctx.beginPath();
  data.forEach((d, i) => {
    const r = gainToRadius(d.gain);
    const ang = (-d.angle * Math.PI) / 180;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  if (isGround) ctx.closePath();

  ctx.fillStyle = 'rgba(232, 121, 249, 0.20)';
  ctx.fill();
  ctx.strokeStyle = '#e879f9';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function PolarPlot({ necOutput, type, sliceValue, groundType, frequencyMHz }: PolarPlotProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isGround = groundType !== 'free';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !necOutput) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = type === 'elevation' && isGround ? h - 24 : h / 2;
    const maxR = type === 'elevation' && isGround ? Math.min(w * 0.43, h - 42) : Math.min(w, h) * 0.40;

    const data = type === 'azimuth' ? necOutput.pattern?.azimuth || [] : necOutput.pattern?.elevation || [];

    if (type === 'azimuth') {
      drawAzimuth(ctx, cx, cy, maxR, data, sliceValue, 'dipole');
    } else {
      drawElevation(ctx, cx, cy, maxR, data, sliceValue, isGround);
    }
  }, [necOutput, type, sliceValue, groundType]);

  return <canvas ref={canvasRef} width={320} height={type === 'elevation' ? 215 : 230} className="w-full max-w-[320px] h-auto block" />;
}