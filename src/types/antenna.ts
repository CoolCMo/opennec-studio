export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Wire {
  id: string;
  label: string;
  x1: number; y1: number; z1: number;
  x2: number; y2: number; z2: number;
  radius: number;
  segments: number;
  tag?: number;
}

export interface FeedPoint {
  wireTag: number;
  segment: number;
  voltage: number;
  phase: number;
}

export interface GroundParams {
  type: 'free' | 'perfect' | 'real';
  epsr?: number;
  sigma?: number;
}

export interface NECInput {
  frequencyMHz: number;
  wires: Wire[];
  feedPoint: FeedPoint;
  ground: GroundParams;
  frequencySweep?: {
    start: number;
    stop: number;
    steps: number;
  };
}

export interface NECOutput {
  impedance: { R: number; X: number };
  swr: number;
  gainDbi: number;
  frontToBackDb: number;
  frequencyMHz?: number;
  pattern?: {
    azimuth: Array<{ angle: number; gain: number }>;
    elevation: Array<{ angle: number; gain: number }>;
  };
  currentDistribution?: Array<{ wireTag: number; segment: number; magnitude: number; phase: number }>;
}

export interface AntennaTemplate {
  id: string;
  name: string;
  description: string;
  defaultParams: Record<string, number>;
  buildGeometry: (params: Record<string, number>, freqMHz: number) => { wires: Wire[]; feedPoint: FeedPoint };
}

export interface SolverMessage {
  type: 'solve' | 'sweep' | 'pattern';
  payload: NECInput;
  requestId: number;
}

export interface SolverResponse {
  requestId: number;
  success: boolean;
  result?: NECOutput;
  error?: string;
  progress?: number;
}