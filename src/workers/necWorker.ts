import type { NECInput, NECOutput, SolverResponse } from '../types/antenna';

let requestId = 0;
const pendingRequests = new Map<number, (response: SolverResponse) => void>();

const worker = new Worker(new URL('./necSolver.ts', import.meta.url), { type: 'module' });

worker.onmessage = (e: MessageEvent<SolverResponse>) => {
  const { requestId: rid, success, result, error } = e.data;
  const resolver = pendingRequests.get(rid);
  if (resolver) {
    pendingRequests.delete(rid);
    if (success && result) {
      resolver({ requestId: rid, success: true, result });
    } else {
      resolver({ requestId: rid, success: false, error: error || 'Solver failed' });
    }
  }
};

export function solveNEC(input: NECInput): Promise<NECOutput> {
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    pendingRequests.set(id, (response) => {
      if (response.success && response.result && !Array.isArray(response.result)) {
        resolve(response.result);
      } else {
        reject(new Error(response.error || 'Solver failed'));
      }
    });
    worker.postMessage({ type: 'solve', payload: input, requestId: id });
  });
}

export function solveSweep(input: NECInput): Promise<NECOutput[]> {
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    pendingRequests.set(id, (response) => {
      if (response.success && response.result && Array.isArray(response.result)) {
        resolve(response.result);
      } else {
        reject(new Error(response.error || 'Sweep failed'));
      }
    });
    worker.postMessage({ type: 'sweep', payload: input, requestId: id });
  });
}

export function terminateWorker() {
  worker.terminate();
}