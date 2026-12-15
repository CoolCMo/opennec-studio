import type { AntennaTemplate, Wire } from '../types/antenna';
export type { AntennaTemplate };
import { wavelengthMeters } from '../workers/necSolver';

function segCount(len: number, freqMHz: number, segsPerHalfWave: number): number {
  const halfWl = 0.5 * wavelengthMeters(freqMHz);
  const ratio = len / halfWl;
  const n = Math.max(3, Math.round(ratio * segsPerHalfWave));
  return n % 2 === 0 ? n + 1 : n;
}

function makeWire(id: string, label: string, x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, radius: number, segs: number): Wire {
  return { id, label, x1, y1, z1, x2, y2, z2, radius, segments: segs, tag: parseInt(id.replace('W', ''), 10) };
}

export const templates: Record<string, AntennaTemplate> = {
  dipole: {
    id: 'dipole',
    name: 'Dipole / Inverted-V',
    description: 'Classic half-wave dipole with adjustable apex angle for Inverted-V',
    defaultParams: { height: 10.5, legScale: 0.96, apexDeg: 180 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const totalLen = 0.475 * wl * params.legScale;
      const half = totalLen / 2;
      const rad = (params.apexDeg * Math.PI) / 180;
      const halfSpan = half * Math.sin(rad / 2);
      const droop = half * Math.cos(rad / 2);
      const yCenter = params.height;
      const yTip = Math.max(0.2, yCenter - droop);
      const r = 0.001;
      return {
        wires: [
          makeWire('W1', 'Left Leg', -halfSpan, yTip, 0, -0.04, yCenter, 0, r, segCount(half, freqMHz, 15)),
          makeWire('W2', 'Right Leg', 0.04, yCenter, 0, halfSpan, yTip, 0, r, segCount(half, freqMHz, 15)),
        ],
        feedPoint: { wireTag: 1, segment: Math.ceil(segCount(half, freqMHz, 15) / 2), voltage: 1, phase: 0 },
      };
    },
  },
  delta_loop: {
    id: 'delta_loop',
    name: 'Full-Wave Delta Loop',
    description: 'Triangular full-wave loop for low-angle DX',
    defaultParams: { loopBaseHeight: 3.0, loopApexHeight: 12.0, loopWidth: 11.0 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const perimeter = 1.03 * wl;
      const base = Math.max(2.0, Math.min(params.loopWidth, perimeter * 0.45));
      const rem = Math.max(2.0, perimeter - base);
      const leg = rem / 2;
      const yBot = Math.max(0.3, params.loopBaseHeight);
      const yTop = Math.max(yBot + 1.5, params.loopApexHeight);
      const triH = yTop - yBot;
      const halfBase = Math.sqrt(Math.max(0.25, leg * leg - triH * triH)) || (base / 2);

      const pts = [
        [-halfBase, yBot, 0],
        [halfBase, yBot, 0],
        [0, yTop, 0],
      ];
      const names = ['Bottom', 'Right Side', 'Left Side'];
      const wires: Wire[] = [];
      const r = 0.001;
      for (let i = 0; i < 3; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % 3];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        wires.push(makeWire(`W${i + 1}`, names[i], a[0], a[1], a[2], b[0], b[1], b[2], r, segCount(len, freqMHz, 15)));
      }
      return {
        wires,
        feedPoint: { wireTag: 1, segment: 1, voltage: 1, phase: 0 },
      };
    },
  },
  moxon: {
    id: 'moxon',
    name: 'Moxon Rectangle (2-El)',
    description: 'Compact 2-element directional array with folded tails',
    defaultParams: { moxonHeight: 10.0, moxonScale: 1.0, moxonGapScale: 1.0 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const s = params.moxonScale;
      const A = 0.365 * wl * s;
      const B = 0.052 * wl * s;
      const C = 0.015 * wl * s * params.moxonGapScale;
      const D = 0.065 * wl * s;
      const E = B + C + D;

      const y = Math.max(1.0, params.moxonHeight);
      const hw = A / 2;
      const zDriven = E / 2;
      const zRefl = -E / 2;
      const zDrivenTip = zDriven - B;
      const zReflTip = zRefl + D;
      const feedHalfGap = Math.max(0.015, 0.002 * wl);
      const r = 0.001;

      return {
        wires: [
          makeWire('W1', 'Driven Left', -hw, y, zDriven, -feedHalfGap, y, zDriven, r, segCount(hw, freqMHz, 15)),
          makeWire('W2', 'Driven Right', feedHalfGap, y, zDriven, hw, y, zDriven, r, segCount(hw, freqMHz, 15)),
          makeWire('W3', 'Driven Tail L', -hw, y, zDriven, -hw, y, zDrivenTip, r, Math.max(3, segCount(B, freqMHz, 15))),
          makeWire('W4', 'Driven Tail R', hw, y, zDriven, hw, y, zDrivenTip, r, Math.max(3, segCount(B, freqMHz, 15))),
          makeWire('W5', 'Reflector Back', -hw, y, zRefl, hw, y, zRefl, r, segCount(A, freqMHz, 15)),
          makeWire('W6', 'Reflector Tail L', -hw, y, zRefl, -hw, y, zReflTip, r, Math.max(3, segCount(D, freqMHz, 15))),
          makeWire('W7', 'Reflector Tail R', hw, y, zRefl, hw, y, zReflTip, r, Math.max(3, segCount(D, freqMHz, 15))),
        ],
        feedPoint: { wireTag: 1, segment: Math.ceil(segCount(hw, freqMHz, 15) / 2), voltage: 1, phase: 0 },
      };
    },
  },
  yagi: {
    id: 'yagi',
    name: 'Yagi-Uda Beam (2–7 El)',
    description: 'Multi-element directional beam with reflector and directors',
    defaultParams: { yagiElements: 3, yagiHeight: 12.0, yagiBoomScale: 1.0, yagiElScale: 1.0 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const nEl = Math.max(2, Math.min(7, Math.round(params.yagiElements)));
      const y = Math.max(1.5, params.yagiHeight);
      const es = params.yagiElScale;
      const bs = params.yagiBoomScale;

      const zRefl = -0.18 * wl * bs;
      const reflLen = 0.495 * wl * es;
      const drvLen = 0.470 * wl * es;
      const gap = Math.max(0.02, 0.002 * wl);
      const r = 0.001;

      const wires: Wire[] = [];
      wires.push(makeWire('W1', 'Reflector', -reflLen / 2, y, zRefl, reflLen / 2, y, zRefl, r, segCount(reflLen, freqMHz, 15)));
      wires.push(makeWire('W2', 'Driven L', -drvLen / 2, y, 0, -gap, y, 0, r, segCount(drvLen / 2, freqMHz, 15)));
      wires.push(makeWire('W3', 'Driven R', gap, y, 0, drvLen / 2, y, 0, r, segCount(drvLen / 2, freqMHz, 15)));

      let zCur = 0;
      for (let d = 1; d <= nEl - 2; d++) {
        const stepWl = Math.max(0.11, 0.165 - (d - 1) * 0.012) * bs;
        zCur += stepWl * wl;
        const dirFrac = Math.max(0.395, 0.445 - (d - 1) * 0.011);
        const dirLen = dirFrac * wl * es;
        wires.push(makeWire(`W${3 + d}`, `Director ${d}`, -dirLen / 2, y, zCur, dirLen / 2, y, zCur, r, segCount(dirLen, freqMHz, 15)));
      }

      return {
        wires,
        feedPoint: { wireTag: 2, segment: Math.ceil(segCount(drvLen / 2, freqMHz, 15) / 2), voltage: 1, phase: 0 },
      };
    },
  },
  inv_l: {
    id: 'inv_l',
    name: 'Inverted-L',
    description: 'Vertical riser with horizontal top wire - good for low bands',
    defaultParams: { invLRiserHeight: 7.0, invLTopScale: 0.95 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const yBase = 0.2;
      const yTop = Math.max(1.0, params.invLRiserHeight);
      const riserLen = Math.max(0.5, yTop - yBase);
      const totalQuarter = 0.245 * wl * params.invLTopScale;
      const horizLen = Math.max(1.0, totalQuarter - riserLen);
      const r = 0.001;

      return {
        wires: [
          makeWire('W1', 'Vertical Riser', 0, yBase, 0, 0, yTop, 0, r, segCount(riserLen, freqMHz, 15)),
          makeWire('W2', 'Horizontal Top', 0, yTop, 0, horizLen, yTop, 0, r, segCount(horizLen, freqMHz, 15)),
        ],
        feedPoint: { wireTag: 1, segment: 1, voltage: 1, phase: 0 },
      };
    },
  },
  efhw: {
    id: 'efhw',
    name: 'End-Fed Half-Wave (EFHW)',
    description: 'Half-wave wire fed at high-impedance end (use 49:1 transformer)',
    defaultParams: { efhwHeight: 8.0, efhwLenScale: 0.96 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const len = 0.475 * wl * params.efhwLenScale;
      const y = Math.max(0.5, params.efhwHeight);
      const xStart = -len / 2;
      const xEnd = len / 2;
      const r = 0.001;

      return {
        wires: [
          makeWire('W1', 'EFHW Radiator', xStart, y, 0, xEnd, y, 0, r, segCount(len, freqMHz, 15)),
        ],
        feedPoint: { wireTag: 1, segment: 1, voltage: 1, phase: 0 },
      };
    },
  },
  vertical: {
    id: 'vertical',
    name: '1/4-Wave Vertical + Radials',
    description: 'Ground-mounted vertical with radial system',
    defaultParams: { radials: 4, radialLenScale: 1.02 },
    buildGeometry: (params, freqMHz) => {
      const wl = wavelengthMeters(freqMHz);
      const vLen = 0.242 * wl * params.radialLenScale;
      const yBase = 0.5;
      const r = 0.001;

      const wires: Wire[] = [
        makeWire('W1', 'Radiator', 0, yBase, 0, 0, yBase + vLen, 0, r, segCount(vLen, freqMHz, 15)),
      ];

      const count = Math.max(1, Math.min(12, Math.round(params.radials)));
      const rLen = 0.255 * wl * params.radialLenScale;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        wires.push(makeWire(`R${i + 1}`, `Radial ${i + 1}`, 0, yBase, 0, Math.cos(ang) * rLen, Math.max(0.05, yBase - 0.15), Math.sin(ang) * rLen, r, segCount(rLen, freqMHz, 15)));
      }

      return {
        wires,
        feedPoint: { wireTag: 1, segment: Math.ceil(segCount(vLen, freqMHz, 15) / 2), voltage: 1, phase: 0 },
      };
    },
  },
};

export function getTemplate(id: string): AntennaTemplate | undefined {
  return templates[id];
}

export function listTemplates(): AntennaTemplate[] {
  return Object.values(templates);
}