import { useState, useEffect } from 'react';
import { wavelengthMeters } from '../workers/necSolver';

interface MatchingCalculatorProps {
  frequencyMHz: number;
  defaultLoadZ: number;
  units: 'm' | 'ft';
}

export function MatchingCalculator({ frequencyMHz, defaultLoadZ, units }: MatchingCalculatorProps) {
  const [z0, setZ0] = useState(50);
  const [zl, setZl] = useState(defaultLoadZ);
  const [vf, setVf] = useState(0.82);
  const [vfPreset, setVfPreset] = useState('0.82');

  const wl = wavelengthMeters(frequencyMHz);
  const qtrFreeM = 0.25 * wl;
  const qtrPhysM = qtrFreeM * vf;
  const halfPhysM = qtrPhysM * 2;
  const zMatch = Math.sqrt(z0 * zl);

  const fmtLen = (m: number) => units === 'ft' ? `${(m * 3.28084).toFixed(2)} ft` : `${m.toFixed(2)} m`;

  useEffect(() => {
    setVf(parseFloat(vfPreset));
  }, [vfPreset]);

  return (
    <div className="bg-gray-950/70 border border-gray-800 rounded p-2.5 space-y-2.5">
      <div className="font-semibold text-gray-200">Quarter-Wave Transformer & Coax Section</div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-gray-400">
          <span className="block mb-1">System Z₀ (Ω)</span>
          <input type="number" value={z0} onChange={e => setZ0(Math.max(1, parseFloat(e.target.value) || 50))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Load Z_L (Ω)</span>
          <input type="number" value={zl} onChange={e => setZl(Math.max(1, parseFloat(e.target.value) || 110))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Coax VF (0.1–1.0)</span>
          <input type="number" step="0.01" min="0.1" max="1" value={vf} onChange={e => setVf(Math.min(1, Math.max(0.1, parseFloat(e.target.value) || 0.82)))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Preset Coax VF</span>
          <select value={vfPreset} onChange={e => setVfPreset(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-200">
            <option value="0.66">PE Solid (0.66)</option>
            <option value="0.82">Foam RG-6/RG-8X (0.82)</option>
            <option value="0.85">Low-Loss Foam (0.85)</option>
            <option value="0.70">PTFE / Teflon (0.70)</option>
          </select>
        </label>
      </div>

      <div className="border-t border-gray-800 pt-2 space-y-1 text-[11px]">
        <div className="flex justify-between"><span className="text-gray-400">Required Z_match = √(Z₀·Z_L):</span><span className="mono text-sky-300">{zMatch.toFixed(1)} Ω</span></div>
        <div className="flex justify-between"><span className="text-gray-400">1/4-λ Free-Space Length:</span><span className="mono text-gray-200">{fmtLen(qtrFreeM)}</span></div>
        <div className="flex justify-between"><span className="text-gray-400">1/4-λ Physical Coax Length:</span><span className="mono text-emerald-300">{fmtLen(qtrPhysM)}</span></div>
        <div className="flex justify-between"><span className="text-gray-400">1/2-λ Physical Coax Length:</span><span className="mono text-amber-300">{fmtLen(halfPhysM)}</span></div>
      </div>
    </div>
  );
}

interface CoaxCalculatorProps {
  frequencyMHz: number;
}

export function CoaxCalculator({ frequencyMHz }: CoaxCalculatorProps) {
  const [coaxType, setCoaxType] = useState('rg8x');
  const [lenFt, setLenFt] = useState(50);
  const [zl, setZl] = useState(50);

  const COAX_LIB: Record<string, { vf: number; loss10: number; z0: number }> = {
    rg58:  { vf: 0.66, loss10: 6.2, z0: 50 },
    rg8x:  { vf: 0.82, loss10: 4.2, z0: 50 },
    rg213: { vf: 0.66, loss10: 2.9, z0: 50 },
    lmr400:{ vf: 0.85, loss10: 1.5, z0: 50 },
    rg8:   { vf: 0.66, loss10: 2.8, z0: 50 },
  };

  const coax = COAX_LIB[coaxType] || COAX_LIB.rg8x;
  const wlM = wavelengthMeters(frequencyMHz);
  const lenM = lenFt * 0.3048;
  const electricalWaves = lenM / wlM;
  const electricalDeg = electricalWaves * 360;

  const lossDbPer100ft = coax.loss10 * Math.sqrt(frequencyMHz / 10);
  const lossDb = (lenFt / 100) * lossDbPer100ft;

  const beta = (2 * Math.PI / wlM) * lenM;
  const z0 = coax.z0;
  const tanB = Math.tan(beta);
  const numR = zl;
  const numI = z0 * tanB;
  const denR = z0;
  const denI = zl * tanB;
  const denMagSq = denR * denR + denI * denI;
  const zinR = z0 * (numR * denR + numI * denI) / denMagSq;
  const zinI = z0 * (numI * denR - numR * denI) / denMagSq;
  const atten = Math.pow(10, -lossDb / 20);
  const zinRatt = zinR * atten;
  const zinIatt = zinI * atten;

  const gammaCoax = Math.abs(zinRatt - z0) / Math.sqrt((zinRatt + z0) ** 2 + zinIatt ** 2);
  const swrCoax = (1 + gammaCoax) / Math.max(1e-4, 1 - gammaCoax);

  return (
    <div className="bg-gray-950/70 border border-gray-800 rounded p-2.5 space-y-2.5">
      <div className="font-semibold text-gray-200">Coax Electrical Length & Loss</div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-gray-400">
          <span className="block mb-1">Coax Type</span>
          <select value={coaxType} onChange={e => setCoaxType(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-200">
            <option value="rg58">RG-58 (50 Ω, VF 0.66)</option>
            <option value="rg8x">RG-8X (50 Ω, VF 0.82)</option>
            <option value="rg213">RG-213 (50 Ω, VF 0.66)</option>
            <option value="lmr400">LMR-400 (50 Ω, VF 0.85)</option>
            <option value="rg8">RG-8 (50 Ω, VF 0.66)</option>
          </select>
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Length (ft)</span>
          <input type="number" step="0.1" value={lenFt} onChange={e => setLenFt(Math.max(0.1, parseFloat(e.target.value) || 50))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Freq (MHz)</span>
          <input type="number" step="0.1" value={frequencyMHz} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" readOnly />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Load Z (Ω)</span>
          <input type="number" step="1" value={zl} onChange={e => setZl(Math.max(1, parseFloat(e.target.value) || 50))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
      </div>
      <div className="border-t border-gray-800 pt-2 space-y-1 text-[11px]">
        <div className="flex justify-between"><span className="text-gray-400">Electrical Length:</span><span className="mono text-sky-300">{electricalDeg.toFixed(0)}° · {electricalWaves.toFixed(3)} λ</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Input Impedance:</span><span className="mono text-emerald-300">{zinRatt.toFixed(1)} {zinIatt >= 0 ? '+' : '-'}j{Math.abs(zinIatt).toFixed(1)} Ω</span></div>
        <div className="flex justify-between"><span className="text-gray-400">SWR at Transceiver:</span><span className="mono text-amber-300">{swrCoax.toFixed(2)}:1</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Est. Loss (dB):</span><span className="mono text-gray-200">{lossDb.toFixed(2)} dB</span></div>
      </div>
    </div>
  );
}

interface ChokeCalculatorProps {
  frequencyMHz: number;
}

export function ChokeCalculator({ frequencyMHz }: ChokeCalculatorProps) {
  const [mix, setMix] = useState('43');
  const [coreOd, setCoreOd] = useState(2.4);
  const [turns, setTurns] = useState(8);

  const FERRITE_MIX: Record<string, { name: string; baseZ: number; freqExp: number }> = {
    31: { name: 'Mix 31', baseZ: 25, freqExp: 0.5 },
    43: { name: 'Mix 43', baseZ: 35, freqExp: 0.45 },
    61: { name: 'Mix 61', baseZ: 15, freqExp: 0.65 },
    77: { name: 'Mix 77', baseZ: 60, freqExp: 0.30 },
  };

  const fMix = FERRITE_MIX[mix] || FERRITE_MIX['43'];
  const refFreq = 30;
  const perTurnZ = fMix.baseZ * Math.pow(frequencyMHz / refFreq, fMix.freqExp) * (coreOd / 2.4);
  const zCm = perTurnZ * turns;

  let recTurns = Math.ceil(500 / perTurnZ);
  if (recTurns < 4) recTurns = 4;
  if (recTurns > 20) recTurns = 20;

  return (
    <div className="bg-gray-950/70 border border-gray-800 rounded p-2.5 space-y-2">
      <div className="font-semibold text-gray-200">Common Mode Choke (Ferrite)</div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-gray-400">
          <span className="block mb-1">Ferrite Mix</span>
          <select value={mix} onChange={e => setMix(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-200">
            <option value="31">Mix 31 (HF, 1–300 MHz)</option>
            <option value="43">Mix 43 (HF/VHF, 1–500 MHz)</option>
            <option value="61">Mix 61 (VHF/UHF, 200–1000 MHz)</option>
            <option value="77">Mix 77 (LF/HF, &lt;2 MHz)</option>
          </select>
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Core OD (in)</span>
          <input type="number" step="0.1" value={coreOd} onChange={e => setCoreOd(Math.max(0.5, parseFloat(e.target.value) || 2.4))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Turns</span>
          <input type="number" step="1" value={turns} onChange={e => setTurns(Math.max(1, parseInt(e.target.value) || 8))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
        </label>
        <label className="text-gray-400">
          <span className="block mb-1">Freq (MHz)</span>
          <input type="number" step="0.1" value={frequencyMHz} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" readOnly />
        </label>
      </div>
      <div className="border-t border-gray-800 pt-2 space-y-1 text-[11px]">
        <div className="flex justify-between"><span className="text-gray-400">Est. Z_cm (Ω):</span><span className="mono text-sky-300">≈ {zCm.toFixed(0)} Ω</span></div>
        <div className="flex justify-between"><span className="text-gray-400">Recommended Turns:</span><span className="mono text-emerald-300">{recTurns} turns (target &gt;500 Ω)</span></div>
      </div>
    </div>
  );
}