import { useRef, useEffect, useMemo } from 'react';
import type { NECOutput } from '../types/antenna';

interface SweepChartsProps {
  sweepData: NECOutput[];
  sweepStart: number;
  sweepStop: number;
}

export function SweepCharts({ sweepData, sweepStart, sweepStop }: SweepChartsProps) {
  const swrCanvasRef = useRef<HTMLCanvasElement>(null);
  const impCanvasRef = useRef<HTMLCanvasElement>(null);

  const { minSwrPt, minReactPt } = useMemo(() => {
    if (!sweepData.length) return { minSwrPt: sweepData[0], minReactPt: sweepData[0] };
    let minSwrPt = sweepData[0];
    let minReactPt = sweepData[0];
    for (const pt of sweepData) {
      if (pt.swr < minSwrPt.swr) minSwrPt = pt;
      if (Math.abs(pt.impedance.X) < Math.abs(minReactPt.impedance.X)) minReactPt = pt;
    }
    return { minSwrPt, minReactPt };
  }, [sweepData]);

  useEffect(() => {
    const canvas = swrCanvasRef.current;
    if (!canvas || !sweepData.length) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pad = { l: 32, r: 10, t: 10, b: 22 };
    const w = canvas.width - pad.l - pad.r;
    const h = canvas.height - pad.t - pad.b;
    const maxSwr = Math.min(10, Math.max(3, Math.ceil(Math.max(...sweepData.map(p => Math.min(10, p.swr))))));

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const y = pad.t + (h * g) / 4;
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + w, y); ctx.stroke();
      const val = (maxSwr * (1 - g / 4)).toFixed(1);
      ctx.fillStyle = '#9ca3af';
      ctx.font = '10px monospace';
      ctx.fillText(val, 2, y + 3);
    }

    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    sweepData.forEach((pt, idx) => {
      const x = pad.l + (w * idx) / (sweepData.length - 1);
      const clamped = Math.min(maxSwr, Math.max(1, pt.swr));
      const y = pad.t + h * (1 - (clamped - 1) / Math.max(0.5, maxSwr - 1));
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = '#9ca3af';
    ctx.font = '10px monospace';
    ctx.fillText(`${sweepStart.toFixed(2)}`, pad.l, canvas.height - 5);
    ctx.fillText(`${sweepStop.toFixed(2)} MHz`, pad.l + w - 52, canvas.height - 5);
  }, [sweepData, sweepStart, sweepStop]);

  useEffect(() => {
    const canvas = impCanvasRef.current;
    if (!canvas || !sweepData.length) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pad = { l: 32, r: 10, t: 10, b: 22 };
    const w = canvas.width - pad.l - pad.r;
    const h = canvas.height - pad.t - pad.b;
    const maxAbs = Math.max(120, ...sweepData.map(p => Math.min(3000, Math.max(Math.abs(p.impedance.R), Math.abs(p.impedance.X)))));
    const midY = pad.t + h / 2;
    const mapY = (val: number) => midY - (Math.max(-maxAbs, Math.min(maxAbs, val)) / maxAbs) * (h / 2);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#374151';
    ctx.beginPath(); ctx.moveTo(pad.l, midY); ctx.lineTo(pad.l + w, midY); ctx.stroke();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    sweepData.forEach((pt, idx) => {
      const x = pad.l + (w * idx) / (sweepData.length - 1);
      const y = mapY(pt.impedance.R);
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    sweepData.forEach((pt, idx) => {
      const x = pad.l + (w * idx) / (sweepData.length - 1);
      const y = mapY(pt.impedance.X);
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [sweepData]);

  return (
    <div className="space-y-3">
      <div className="bg-gray-950 border border-gray-800 rounded p-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-medium text-gray-300">SWR vs. Frequency</span>
          <span className="text-[11px] mono text-emerald-400">Min SWR: {minSwrPt?.swr.toFixed(2)} @ {minSwrPt?.frequencyMHz.toFixed(2)} MHz</span>
        </div>
        <canvas ref={swrCanvasRef} width="340" height="150" className="w-full h-36 block" />
      </div>

      <div className="bg-gray-950 border border-gray-800 rounded p-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-medium text-gray-300">Impedance: <span className="text-sky-400">R (Ω)</span> & <span className="text-rose-400">jX (Ω)</span></span>
          <span className="text-[11px] mono text-sky-300">Min |X| @ {minReactPt?.frequencyMHz.toFixed(2)} MHz</span>
        </div>
        <canvas ref={impCanvasRef} width="340" height="150" className="w-full h-36 block" />
      </div>
    </div>
  );
}