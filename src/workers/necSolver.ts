import type { NECInput, NECOutput, Wire, Vec3 } from '../types/antenna';

const C_MPS = 299.792458;
const MU0 = 4 * Math.PI * 1e-7;
const EPS0 = 8.854187817e-12;

interface Complex { re: number; im: number }

const I_UNIT: Complex = { re: 0, im: 1 };

function cAdd(a: Complex, b: Complex): Complex { return { re: a.re + b.re, im: a.im + b.im }; }
function cSub(a: Complex, b: Complex): Complex { return { re: a.re - b.re, im: a.im - b.im }; }
function cMul(a: Complex, b: Complex): Complex { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }; }
function cDiv(a: Complex, b: Complex): Complex {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
function cScale(a: Complex, s: number): Complex { return { re: a.re * s, im: a.im * s }; }
function cExp(a: Complex): Complex {
  const e = Math.exp(a.re);
  return { re: e * Math.cos(a.im), im: e * Math.sin(a.im) };
}
function cLog(a: Complex): Complex {
  const r = Math.sqrt(a.re * a.re + a.im * a.im);
  return { re: Math.log(r), im: Math.atan2(a.im, a.re) };
}
function cAbs(a: Complex): number { return Math.sqrt(a.re * a.re + a.im * a.im); }

function wavelengthMeters(freqMHz: number): number { return C_MPS / freqMHz; }
function waveNumber(freqMHz: number): number { return 2 * Math.PI / wavelengthMeters(freqMHz); }

function wireLength(wire: Wire): number {
  return Math.hypot(wire.x2 - wire.x1, wire.y2 - wire.y1, wire.z2 - wire.z1);
}

function wireDirection(wire: Wire): Vec3 {
  const len = wireLength(wire);
  return { x: (wire.x2 - wire.x1) / len, y: (wire.y2 - wire.y1) / len, z: (wire.z2 - wire.z1) / len };
}

function segmentCenter(wire: Wire, seg: number): Vec3 {
  const t = (seg + 0.5) / wire.segments;
  return {
    x: wire.x1 + (wire.x2 - wire.x1) * t,
    y: wire.y1 + (wire.y2 - wire.y1) * t,
    z: wire.z1 + (wire.z2 - wire.z1) * t,
  };
}

function segmentVector(wire: Wire, seg: number): Vec3 {
  return {
    x: (wire.x2 - wire.x1) / wire.segments,
    y: (wire.y2 - wire.y1) / wire.segments,
    z: (wire.z2 - wire.z1) / wire.segments,
  };
}

function dot(a: Vec3, b: Vec3): number { return a.x * b.x + a.y * b.y + a.z * b.z; }
function sub(a: Vec3, b: Vec3): Vec3 { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
function norm(a: Vec3): number { return Math.sqrt(dot(a, a)); }

function greenFunction(R: number, k: number): { G: Complex; dG: Complex } {
  if (R < 1e-10) return { G: { re: 0, im: 0 }, dG: { re: 0, im: 0 } };
  const kR = k * R;
  const cos_kR = Math.cos(kR);
  const sin_kR = Math.sin(kR);
  const G = cos_kR / R;
  const dG = -(sin_kR / R + cos_kR / (R * R));
  return { G: { re: G, im: 0 }, dG: { re: dG, im: 0 } };
}

function mutualImpedance(
  wireI: Wire, segI: number,
  wireJ: Wire, segJ: number,
  k: number
): Complex {
  const pi = segmentCenter(wireI, segI);
  const pj = segmentCenter(wireJ, segJ);
  const R = norm(sub(pi, pj));
  const { G } = greenFunction(R, k);
  const li = segmentVector(wireI, segI);
  const lj = segmentVector(wireJ, segJ);
  const cosAlpha = dot(wireDirection(wireI), wireDirection(wireJ));
  const factor = (k * MU0) / (4 * Math.PI);
  const Zre = factor * G.re * cosAlpha * norm(li) * norm(lj);
  return { re: 0, im: Zre };
}

function solveNEC(input: NECInput): NECOutput {
  const { frequencyMHz, wires, feedPoint, ground } = input;
  const k = waveNumber(frequencyMHz);

  const totalSegments = wires.reduce((sum, w) => sum + w.segments, 0);
  if (totalSegments === 0) {
    return { impedance: { R: 0, X: 0 }, swr: 999, gainDbi: 0, frontToBackDb: 0 };
  }

  const Z: Complex[][] = Array(totalSegments)
    .fill(null)
    .map(() => Array(totalSegments).fill(null).map(() => ({ re: 0, im: 0 })));

  const V: Complex[] = Array(totalSegments).fill({ re: 0, im: 0 });

  const wireSegMap: Array<{ wireIdx: number; seg: number }> = [];
  for (let wi = 0; wi < wires.length; wi++) {
    for (let si = 0; si < wires[wi].segments; si++) {
      wireSegMap.push({ wireIdx: wi, seg: si });
    }
  }

  for (let i = 0; i < totalSegments; i++) {
    const { wireIdx: wi, seg: si } = wireSegMap[i];
    const wireI = wires[wi];
    for (let j = 0; j < totalSegments; j++) {
      const { wireIdx: wj, seg: sj } = wireSegMap[j];
      const wireJ = wires[wj];
      let Zij = mutualImpedance(wireI, si, wireJ, sj, k);

      if (i === j) {
        const a = wireI.radius;
        const len = wireLength(wireI) / wireI.segments;
        const selfTerm = (k * MU0) / (4 * Math.PI) * (Math.log(len / a) - 1);
        Zij = cAdd(Zij, { re: 0, im: selfTerm });
      }

      if (ground.type !== 'free') {
        const imgWireJ = { ...wireJ, y1: -wireJ.y1, y2: -wireJ.y2 };
        let Zimg = mutualImpedance(wireI, si, imgWireJ, sj, k);
        if (ground.type === 'perfect') {
          Zij = cAdd(Zij, Zimg);
        } else if (ground.type === 'real') {
          const reflCoeff = 0.82;
          Zimg = cScale(Zimg, reflCoeff);
          Zij = cAdd(Zij, Zimg);
        }
      }
      Z[i][j] = Zij;
    }
  }

  const feedWireIdx = wires.findIndex(w => w.tag === feedPoint.wireTag);
  if (feedWireIdx >= 0) {
    let segCount = 0;
    for (let wi = 0; wi < feedWireIdx; wi++) segCount += wires[wi].segments;
    const feedSeg = segCount + feedPoint.segment - 1;
    if (feedSeg >= 0 && feedSeg < totalSegments) {
      const phase = feedPoint.phase * Math.PI / 180;
      V[feedSeg] = { re: feedPoint.voltage * Math.cos(phase), im: feedPoint.voltage * Math.sin(phase) };
    }
  }

  const I = solveLinearSystem(Z, V);

  const feedSegIdx = wireSegMap.findIndex(m => m.wireIdx === feedWireIdx && m.seg === feedPoint.segment - 1);
  let Zin = { re: 50, im: 0 };
  if (feedSegIdx >= 0 && I[feedSegIdx] && cAbs(I[feedSegIdx]) > 1e-12) {
    const v = V[feedSegIdx];
    const i = I[feedSegIdx];
    Zin = cDiv(v, i);
    if (!isFinite(Zin.re)) Zin.re = 50;
    if (!isFinite(Zin.im)) Zin.im = 0;
  }

  const gamma = Math.sqrt((Zin.re - 50) ** 2 + Zin.im ** 2) / Math.sqrt((Zin.re + 50) ** 2 + Zin.im ** 2);
  const swr = (1 + gamma) / Math.max(1e-4, 1 - gamma);

  const { gainDbi, frontToBackDb, pattern } = computePattern(wires, I, wireSegMap, k, frequencyMHz, ground);

  return {
    impedance: { R: Zin.re, X: Zin.im },
    swr: Math.min(swr, 999),
    gainDbi,
    frontToBackDb,
    pattern,
    currentDistribution: I.map((val, idx) => ({
      wireTag: wireSegMap[idx].wireIdx + 1,
      segment: wireSegMap[idx].seg + 1,
      magnitude: cAbs(val),
      phase: Math.atan2(val.im, val.re) * 180 / Math.PI,
    })),
  };
}

function solveLinearSystem(Z: Complex[][], V: Complex[]): Complex[] {
  const n = Z.length;
  if (n === 0) return [];

  const A = Z.map(row => row.map(c => ({ re: c.re, im: c.im })));
  const b = V.map(c => ({ re: c.re, im: c.im }));

  for (let i = 0; i < n; i++) {
    let maxRow = i;
    let maxVal = cAbs(A[i][i]);
    for (let r = i + 1; r < n; r++) {
      const val = cAbs(A[r][i]);
      if (val > maxVal) { maxVal = val; maxRow = r; }
    }
    if (maxRow !== i) { [A[i], A[maxRow]] = [A[maxRow], A[i]]; [b[i], b[maxRow]] = [b[maxRow], b[i]]; }

    const pivot = A[i][i];
    const pivotMag = pivot.re * pivot.re + pivot.im * pivot.im;
    if (pivotMag < 1e-12) continue;

    for (let j = i; j < n; j++) A[i][j] = cDiv(A[i][j], pivot);
    b[i] = cDiv(b[i], pivot);

    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = A[r][i];
      for (let j = i; j < n; j++) {
        const prod = cMul(factor, A[i][j]);
        A[r][j] = cSub(A[r][j], prod);
      }
      const prod = cMul(factor, b[i]);
      b[r] = cSub(b[r], prod);
    }
  }

  return b;
}

function computePattern(
  wires: Wire[],
  I: Complex[],
  wireSegMap: Array<{ wireIdx: number; seg: number }>,
  k: number,
  frequencyMHz: number,
  ground: NECInput['ground']
): { gainDbi: number; frontToBackDb: number; pattern: { azimuth: Array<{ angle: number; gain: number }>; elevation: Array<{ angle: number; gain: number }> } } {
  const azimuth: Array<{ angle: number; gain: number }> = [];
  const elevation: Array<{ angle: number; gain: number }> = [];

  for (let az = 0; az < 360; az += 5) {
    const azRad = az * Math.PI / 180;
    let Ex = { re: 0, im: 0 }, Ey = { re: 0, im: 0 }, Ez = { re: 0, im: 0 };
    let idx = 0;
    for (const wire of wires) {
      for (let s = 0; s < wire.segments; s++) {
        const segCenter = segmentCenter(wire, s);
        const segVec = segmentVector(wire, s);
        const Iseg = I[idx++];
        const R = norm(segCenter);
        if (R < 1e-6) continue;
        const phase = k * (segCenter.x * Math.cos(azRad) + segCenter.z * Math.sin(azRad));
        const factor = cScale({ re: Math.cos(phase), im: -Math.sin(phase) }, (k * MU0 / (4 * Math.PI)) * cAbs(Iseg) * norm(segVec) / R);
        Ex = cAdd(Ex, factor);
        Ez = cAdd(Ez, factor);
      }
    }
    const Etheta = cMul(Ex, { re: Math.cos(azRad), im: 0 });
    const Ephi = cMul(Ez, { re: -Math.sin(azRad), im: 0 });
    const gain = 20 * Math.log10(Math.sqrt(cAbs(Etheta)**2 + cAbs(Ephi)**2) + 1e-10);
    azimuth.push({ angle: az, gain });
  }

  for (let el = -90; el <= 90; el += 2) {
    const elRad = el * Math.PI / 180;
    let Ex = { re: 0, im: 0 }, Ey = { re: 0, im: 0 }, Ez = { re: 0, im: 0 };
    let idx = 0;
    for (const wire of wires) {
      for (let s = 0; s < wire.segments; s++) {
        const segCenter = segmentCenter(wire, s);
        const segVec = segmentVector(wire, s);
        const Iseg = I[idx++];
        const R = norm(segCenter);
        if (R < 1e-6) continue;
        const phase = k * (segCenter.y * Math.cos(elRad) + segCenter.z * Math.sin(elRad));
        const factor = cScale({ re: Math.cos(phase), im: -Math.sin(phase) }, (k * MU0 / (4 * Math.PI)) * cAbs(Iseg) * norm(segVec) / R);
        Ey = cAdd(Ey, factor);
        Ez = cAdd(Ez, factor);
      }
    }
    const Etheta = cMul(Ey, { re: Math.cos(elRad), im: 0 });
    const Ephi = cMul(Ez, { re: -Math.sin(elRad), im: 0 });
    const gain = 20 * Math.log10(Math.sqrt(cAbs(Etheta)**2 + cAbs(Ephi)**2) + 1e-10);
    elevation.push({ angle: el, gain });
  }

  const allGains = [...azimuth.map(a => a.gain), ...elevation.map(e => e.gain)];
  const maxGain = Math.max(...allGains);
  const forwardGain = azimuth.find(a => a.angle === 0)?.gain || maxGain;
  const backGain = azimuth.find(a => a.angle === 180)?.gain || -100;
  const frontToBackDb = Math.max(0, forwardGain - backGain);

  return { gainDbi: maxGain, frontToBackDb, pattern: { azimuth, elevation } };
}

function solveSweep(input: NECInput): NECOutput[] {
  if (!input.frequencySweep) return [solveNEC(input)];
  const { start, stop, steps } = input.frequencySweep;
  const results: NECOutput[] = [];
  for (let i = 0; i < steps; i++) {
    const freq = start + (stop - start) * i / (steps - 1);
    results.push(solveNEC({ ...input, frequencyMHz: freq }));
  }
  return results;
}

self.onmessage = (e: MessageEvent) => {
  const { type, payload, requestId } = e.data as { type: string; payload: NECInput; requestId: number };
  try {
    let result: NECOutput | NECOutput[];
    if (type === 'sweep') result = solveSweep(payload);
    else result = solveNEC(payload);
    self.postMessage({ requestId, success: true, result });
  } catch (error) {
    self.postMessage({ requestId, success: false, error: String(error) });
  }
};

export { solveNEC, solveSweep, wavelengthMeters };