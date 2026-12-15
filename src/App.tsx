import { useState, useEffect, useCallback, useMemo } from 'react';
import { Viewer3D, CameraControls } from './components/Viewer3D';
import { PolarPlot } from './components/PolarPlot';
import { SweepCharts } from './components/SweepCharts';
import { MatchingCalculator, CoaxCalculator, ChokeCalculator } from './components/Calculators';
import { listTemplates, getTemplate } from './utils/templates';
import { type AntennaTemplate } from './types/antenna';
import { solveNEC, solveSweep } from './workers/necWorker';
import type { NECInput, NECOutput, Wire } from './types/antenna';

const BAND_PRESETS = [
  { value: 'custom', label: 'Custom' },
  { value: '1.835', label: '160m (1.835 MHz)' },
  { value: '3.65', label: '80m (3.65 MHz)' },
  { value: '7.15', label: '40m (7.15 MHz)' },
  { value: '14.15', label: '20m (14.15 MHz)' },
  { value: '21.25', label: '15m (21.25 MHz)' },
  { value: '28.40', label: '10m (28.40 MHz)' },
  { value: '50.15', label: '6m (50.15 MHz)' },
  { value: '146.00', label: '2m (146.00 MHz)' },
  { value: '432.10', label: '70cm (432.10 MHz)' },
];

const GROUND_MODELS = [
  { value: 'free', label: 'Free Space' },
  { value: 'perfect', label: 'Perfect Ground' },
  { value: 'real', label: 'Real Ground (Avg)' },
];

function App() {
  const [frequencyMHz, setFrequencyMHz] = useState(14.15);
  const [bandPreset, setBandPreset] = useState('14.15');
  const [groundModel, setGroundModel] = useState<'free' | 'perfect' | 'real'>('real');
  const [units, setUnits] = useState<'m' | 'ft'>('m');
  const [templateId, setTemplateId] = useState('dipole');
  const [awg, setAwg] = useState(14);
  const [segsPerHalfWave, setSegsPerHalfWave] = useState(15);
  const [templateParams, setTemplateParams] = useState<Record<string, number>>({});
  const [showPattern, setShowPattern] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [azElevSlice, setAzElevSlice] = useState(20);
  const [elAzSlice, setElAzSlice] = useState(0);
  const [sweepStart, setSweepStart] = useState(13.8);
  const [sweepStop, setSweepStop] = useState(14.5);
  const [sweepSteps, setSweepSteps] = useState(29);
  const [rightTab, setRightTab] = useState<'patterns' | 'sweep' | 'match' | 'line' | 'choke'>('patterns');
  const [leftTab, setLeftTab] = useState<'builder' | 'wires' | 'checks'>('builder');

  const [necOutput, setNecOutput] = useState<NECOutput | null>(null);
  const [sweepData, setSweepData] = useState<NECOutput[]>([]);
  const [solving, setSolving] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const template = useMemo(() => getTemplate(templateId), [templateId]);
  const templates = useMemo(() => listTemplates(), []);

  const defaultParams = template?.defaultParams || {};
  const currentParams = useMemo(() => ({ ...defaultParams, ...templateParams }), [defaultParams, templateParams]);

  const wires = useMemo(() => {
    if (!template) return [];
    const { wires } = template.buildGeometry(currentParams, frequencyMHz);
    return wires;
  }, [template, currentParams, frequencyMHz]);

  const feedPoint = useMemo(() => {
    if (!template) return { x: 0, y: 0, z: 0 };
    const { feedPoint } = template.buildGeometry(currentParams, frequencyMHz);
    return { x: 0, y: 0, z: 0 };
  }, [template, currentParams, frequencyMHz]);

  const runSolve = useCallback(async () => {
    if (!template) return;
    setSolving(true);
    setError(null);
    try {
      const { feedPoint: fp } = template.buildGeometry(currentParams, frequencyMHz);
      const input: NECInput = {
        frequencyMHz,
        wires: wires.map((w, i) => ({ ...w, tag: i + 1 })),
        feedPoint: { wireTag: fp.wireTag, segment: fp.segment, voltage: fp.voltage, phase: fp.phase },
        ground: { type: groundModel, epsr: 13, sigma: 0.005 },
      };
      const result = await solveNEC(input);
      setNecOutput({ ...result, frequencyMHz });
    } catch (err) {
      setError(String(err));
    } finally {
      setSolving(false);
    }
  }, [template, currentParams, frequencyMHz, wires, groundModel]);

  const runSweep = useCallback(async () => {
    if (!template) return;
    setSweeping(true);
    setError(null);
    try {
      const { feedPoint: fp } = template.buildGeometry(currentParams, frequencyMHz);
      const input: NECInput = {
        frequencyMHz,
        wires: wires.map((w, i) => ({ ...w, tag: i + 1 })),
        feedPoint: { wireTag: fp.wireTag, segment: fp.segment, voltage: fp.voltage, phase: fp.phase },
        ground: { type: groundModel, epsr: 13, sigma: 0.005 },
        frequencySweep: { start: sweepStart, stop: sweepStop, steps: sweepSteps },
      };
      const results = await solveSweep(input);
      setSweepData(results.map((r, i) => ({ ...r, frequencyMHz: sweepStart + (sweepStop - sweepStart) * i / (sweepSteps - 1) })));
    } catch (err) {
      setError(String(err));
    } finally {
      setSweeping(false);
    }
  }, [template, currentParams, frequencyMHz, wires, groundModel, sweepStart, sweepStop, sweepSteps]);

  useEffect(() => {
    runSolve();
  }, [runSolve]);

  const handleFrequencyChange = (f: number) => {
    const clamped = Math.max(0.5, f);
    setFrequencyMHz(clamped);
    const span = clamped > 100 ? 2.0 : clamped > 25 ? 0.8 : 0.35;
    setSweepStart(+(clamped - span).toFixed(3));
    setSweepStop(+(clamped + span).toFixed(3));
    setBandPreset('custom');
  };

  const handleBandPresetChange = (value: string) => {
    if (value === 'custom') return;
    const f = parseFloat(value);
    setFrequencyMHz(f);
    setBandPreset(value);
    const span = f > 100 ? 2.0 : f > 25 ? 0.8 : 0.35;
    setSweepStart(+(f - span).toFixed(3));
    setSweepStop(+(f + span).toFixed(3));
  };

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    const tpl = getTemplate(id);
    if (tpl) setTemplateParams(tpl.defaultParams);
  };

  const handleParamChange = (key: string, value: number) => {
    setTemplateParams(prev => ({ ...prev, [key]: value }));
  };

  const rebuild = () => {
    runSolve();
    runSweep();
  };

  const exportNec = () => {
    if (!template || !necOutput) return;
    const f = frequencyMHz;
    const tagTitle = templateId === 'yagi' ? `YAGI_${currentParams.yagiElements || 3}EL` : templateId.toUpperCase();
    const lines = [
      `CM OpenNEC Studio — ${tagTitle} @ ${f.toFixed(3)} MHz`,
      `CE`,
      `SY FREQ=${f.toFixed(4)}`
    ];
    wires.forEach((w, idx) => {
      const tag = idx + 1;
      lines.push(`GW ${tag} ${w.segments} ${w.x1.toFixed(4)} ${w.y1.toFixed(4)} ${w.z1.toFixed(4)} ${w.x2.toFixed(4)} ${w.y2.toFixed(4)} ${w.z2.toFixed(4)} ${w.radius.toFixed(6)}`);
    });
    lines.push(`GE ${groundModel === 'free' ? 0 : 1}`);
    if (groundModel === 'real') lines.push(`GN 2 0 0 0 13.0 0.005`);
    else if (groundModel === 'perfect') lines.push(`GN 1`);
    lines.push(`EK`);
    lines.push(`EX 0 1 1 0 1.0 0.0`);
    lines.push(`FR 0 1 0 0 ${f.toFixed(4)} 0`);
    lines.push(`RP 0 37 73 1000 0 0 5 5`);
    lines.push(`EN`);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${templateId}-${f}mhz.nec`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    if (!necOutput) return;
    const wl = 299.792458 / frequencyMHz;
    const win = window.open('', '_blank');
    win?.document.write(`
      <html><head><title>Antenna Report — ${templateId}</title>
      <style>body{font-family:sans-serif;background:#fff;color:#000;padding:20px;}h1{font-size:18px;margin-bottom:4px;}h2{font-size:14px;border-bottom:1px solid #ccc;padding-bottom:4px;margin-top:16px;}table{border-collapse:collapse;width:100%;margin:8px 0;}td,th{border:1px solid #ddd;padding:4px 8px;text-align:left;}pre{background:#f4f4f4;padding:8px;overflow:auto;}small{color:#666;}</style>
      </head><body>
      <h1>OpenNEC Studio — Antenna Report</h1>
      <small>Generated ${new Date().toLocaleString()} · NEC-2 MoM Solver</small>
      <h2>Antenna</h2>
      <table>
        <tr><th>Template</th><td>${template?.name || templateId}</td></tr>
        <tr><th>Frequency</th><td>${frequencyMHz.toFixed(3)} MHz</td></tr>
        <tr><th>Wavelength</th><td>${wl.toFixed(3)} m</td></tr>
        <tr><th>Ground Model</th><td>${groundModel}</td></tr>
        <tr><th>Wire Gauge</th><td>${awg} AWG</td></tr>
        <tr><th>Segments / Half-λ</th><td>${segsPerHalfWave}</td></tr>
      </table>
      <h2>Results at ${frequencyMHz.toFixed(2)} MHz</h2>
      <table>
        <tr><th>Impedance</th><td>${necOutput.impedance.R.toFixed(1)} ${necOutput.impedance.X >= 0 ? '+' : '-'}j${Math.abs(necOutput.impedance.X).toFixed(1)} Ω</td></tr>
        <tr><th>SWR</th><td>${necOutput.swr.toFixed(2)}:1</td></tr>
        <tr><th>Peak Gain</th><td>${necOutput.gainDbi.toFixed(1)} dBi</td></tr>
        <tr><th>F/B Ratio</th><td>${necOutput.frontToBackDb.toFixed(1)} dB</td></tr>
      </table>
      </body></html>
    `);
    win?.document.close();
  };

  const modelHud = useMemo(() => {
    const wl = 299.792458 / frequencyMHz;
    const label = templateId === 'yagi' ? `${currentParams.yagiElements || 3}-EL YAGI` : templateId.toUpperCase();
    return `${label} · ${frequencyMHz.toFixed(2)} MHz · λ = ${wl.toFixed(2)}m`;
  }, [templateId, currentParams, frequencyMHz]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col select-none bg-gray-950">
      {error && <div className="bg-rose-950 border-b border-rose-700 text-rose-200 px-3 py-1.5 text-xs mono z-50">Error: {error}</div>}

      <header className="h-12 bg-gray-900 border-b border-gray-800 px-3 flex items-center justify-between gap-2 shrink-0 z-40">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
            <span className="font-semibold text-sm tracking-wide text-gray-100">OpenNEC Studio</span>
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 mono">NEC-2 MoM SOLVER</span>
          </div>
          <div className="h-4 w-px bg-gray-800"></div>

          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <label className="flex items-center gap-1 text-xs text-gray-400">
              <span>Freq (MHz):</span>
              <input type="number" step="0.1" min="1" max="500" value={frequencyMHz} onChange={e => handleFrequencyChange(parseFloat(e.target.value))} className="w-18 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-white mono focus:outline-none focus:border-sky-500" />
            </label>
            <label className="flex items-center gap-1 text-xs text-gray-400 shrink-0">
              <span>Band:</span>
              <select value={bandPreset} onChange={e => handleBandPresetChange(e.target.value)} className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 focus:outline-none focus:border-sky-500">
                {BAND_PRESETS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1 text-xs text-gray-400 shrink-0">
              <span>Ground:</span>
              <select value={groundModel} onChange={e => setGroundModel(e.target.value as 'free' | 'perfect' | 'real')} className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 focus:outline-none focus:border-sky-500">
                {GROUND_MODELS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1 text-xs text-gray-400 shrink-0">
              <span>Units:</span>
              <select value={units} onChange={e => setUnits(e.target.value as 'm' | 'ft')} className="bg-gray-800 border border-gray-700 rounded px-1 py-1 text-xs text-gray-200 focus:outline-none focus:border-sky-500">
                <option value="m">Meters</option>
                <option value="ft">Feet</option>
              </select>
            </label>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button onClick={runSweep} disabled={sweeping} className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium transition cursor-pointer disabled:opacity-50">{sweeping ? 'Sweeping...' : 'Run Sweep'}</button>
          <button onClick={exportNec} className="px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs transition cursor-pointer">Export .NEC</button>
          <button onClick={printReport} className="px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 border border-gray-700 text-gray-200 text-xs transition cursor-pointer">Print Report</button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <aside className="w-80 bg-gray-900 border-r border-gray-800 flex flex-col shrink-0">
          <div className="flex border-b border-gray-800 text-xs font-medium">
            {(['builder', 'wires', 'checks'] as const).map(tab => (
              <button key={tab} onClick={() => setLeftTab(tab)} className={`flex-1 py-2 ${leftTab === tab ? 'text-sky-400 border-b-2 border-sky-400' : 'text-gray-400 hover:text-gray-200'} cursor-pointer`}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)} {tab === 'wires' && <span className="ml-1">({wires.length})</span>}
              </button>
            ))}
          </div>

          <div className="p-3 overflow-y-auto space-y-3 text-xs flex-1">
            {leftTab === 'builder' && (
              <>
                <div>
                  <label className="block text-gray-400 mb-1">Antenna Template</label>
                  <select value={templateId} onChange={e => handleTemplateChange(e.target.value)} className="w-full bg-gray-800 border border-gray-700 rounded px-2.5 py-1.5 text-gray-100 focus:outline-none focus:border-sky-500">
                    {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>

                <div className="space-y-2.5 bg-gray-950/70 border border-gray-800 rounded p-2.5">
                  {Object.entries(currentParams).map(([key, value]) => {
                    const unitLabel = units === 'ft' ? 'ft' : 'm';
                    const toDisp = (m: number) => units === 'ft' ? (m * 3.28084).toFixed(1) : m.toFixed(1);
                    const fromDisp = (v: number) => units === 'ft' ? v / 3.28084 : v;
                    const displayVal = key.includes('Height') || key.includes('Width') || key.includes('Scale') ? toDisp(value) : value;
                    return (
                      <div key={key}>
                        <div className="flex justify-between text-[11px] mb-0.5">
                          <span className="text-gray-400">{key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())}</span>
                          <span className="mono text-gray-200">{displayVal}{key.includes('Deg') ? '°' : key.includes('Scale') ? '' : key.includes('Height') || key.includes('Width') ? ` ${unitLabel}` : ''}</span>
                        </div>
                        <input type="range" min="0" max={key.includes('Elements') ? 7 : key.includes('Deg') ? 180 : key.includes('Scale') ? 2 : 50} step={key.includes('Elements') ? 1 : key.includes('Deg') ? 5 : key.includes('Scale') ? 0.01 : 0.5} value={displayVal} onChange={e => handleParamChange(key, fromDisp(parseFloat(e.target.value)))} className="w-full accent-sky-500 cursor-pointer" />
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-gray-400 mb-1">Wire Gauge</label>
                    <select value={awg} onChange={e => setAwg(parseInt(e.target.value))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-gray-100">
                      <option value="12">12 AWG (2.05 mm)</option>
                      <option value="14">14 AWG (1.63 mm)</option>
                      <option value="16">16 AWG (1.29 mm)</option>
                      <option value="18">18 AWG (1.02 mm)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Segs / Half-λ</label>
                    <input type="number" min="5" max="61" step="2" value={segsPerHalfWave} onChange={e => setSegsPerHalfWave(Math.max(5, parseInt(e.target.value) || 15))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" />
                  </div>
                </div>

                <button onClick={rebuild} disabled={solving || sweeping} className="w-full py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition cursor-pointer disabled:opacity-50">Rebuild & Fit Camera</button>

                <div className="border-t border-gray-800 pt-2.5 space-y-1.5">
                  <div className="text-[11px] uppercase tracking-wider text-gray-500 font-semibold">Live Point Metrics</div>
                  <div className="flex justify-between"><span className="text-gray-400">Est. Impedance (Z):</span><span className="mono text-sky-300">{necOutput ? `${necOutput.impedance.R.toFixed(1)} ${necOutput.impedance.X >= 0 ? '+' : '-'}j${Math.abs(necOutput.impedance.X).toFixed(1)} Ω` : '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">SWR @ Freq:</span><span className="mono text-emerald-300">{necOutput ? `${necOutput.swr.toFixed(2)}:1` : '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Est. Peak Gain:</span><span className="mono text-amber-300">{necOutput ? `${necOutput.gainDbi.toFixed(1)} dBi` : '—'}</span></div>
                  <div className="flex justify-between"><span className="text-gray-400">Est. F/B Ratio:</span><span className="mono text-fuchsia-300">{necOutput ? `${necOutput.frontToBackDb.toFixed(1)} dB` : '—'}</span></div>
                </div>
              </>
            )}

            {leftTab === 'wires' && (
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Coordinates in meters (NEC frame)</span>
                </div>
                <div className="space-y-2">
                  {wires.map(w => (
                    <div key={w.id} className="bg-gray-950/80 border border-gray-800 rounded p-2 space-y-1">
                      <div className="flex justify-between font-medium text-gray-200">
                        <span>{w.id}: {w.label}</span>
                        <span className="mono text-[11px] text-sky-400">{w.segments} segs</span>
                      </div>
                      <div className="mono text-[11px] text-gray-400">({w.x1.toFixed(2)}, {w.y1.toFixed(2)}, {w.z1.toFixed(2)}) → ({w.x2.toFixed(2)}, {w.y2.toFixed(2)}, {w.z2.toFixed(2)})</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {leftTab === 'checks' && (
              <div>
                <p className="text-gray-400 leading-relaxed mb-2">Pre-solve checks flag geometry choices that commonly cause NEC-2 segmentation or ground-coupling errors.</p>
                <div className="space-y-2">
                  {wires.map(w => {
                    const wl = 299.792458 / frequencyMHz;
                    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1, w.z2 - w.z1);
                    const segLen = len / Math.max(1, w.segments);
                    const minSeg = wl * 0.002;
                    const maxSeg = wl * 0.15;
                    const issues: Array<{level: string; text: string}> = [];
                    if (segLen > maxSeg) issues.push({ level: 'warn', text: `${w.id} (${w.label}): segment length (${segLen.toFixed(2)}m) > 0.15λ. Increase segments.` });
                    if (segLen < minSeg && len > 0.05) issues.push({ level: 'info', text: `${w.id} (${w.label}): very short segments (${segLen.toFixed(3)}m) may slow NEC-2 matrix fill.` });
                    if (groundModel !== 'free' && (w.y1 < 0.02 || w.y2 < 0.02)) issues.push({ level: 'warn', text: `${w.id} (${w.label}): endpoint near/below Y=0 ground plane.` });
                    if (issues.length === 0) issues.push({ level: 'ok', text: `${w.id} (${w.label}): OK` });
                    return issues.map((issue, i) => (
                      <div key={`${w.id}-${i}`} className={`border rounded p-2 text-[11px] ${issue.level === 'warn' ? 'border-amber-500/40 bg-amber-500/10 text-amber-200' : issue.level === 'info' ? 'border-sky-500/30 bg-sky-500/10 text-sky-200' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'}`}>
                        {issue.text}
                      </div>
                    ));
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>

        <main className="flex-1 flex flex-col min-w-0 relative bg-gray-950">
          <div id="viewportContainer" className="flex-1 relative min-h-0">
            <Viewer3D
              wires={wires}
              feedPoint={feedPoint}
              necOutput={necOutput}
              showPattern={showPattern}
              showGrid={showGrid}
              groundType={groundModel}
              frequencyMHz={frequencyMHz}
              onCameraReset={rebuild}
            />
            <div className="absolute top-3 right-3 z-10 bg-gray-900/90 backdrop-blur border border-gray-800 rounded-lg px-3 py-1.5 text-xs mono text-gray-300 pointer-events-none">{modelHud}</div>
            <div className="absolute bottom-3 left-3 z-10 bg-gray-900/85 backdrop-blur border border-gray-800 rounded px-2.5 py-1.5 text-[11px] text-gray-300 pointer-events-none">Drag to orbit · Scroll to zoom · <span className="text-sky-400 font-semibold">━━</span> Driven/Radiator · <span className="text-slate-400 font-semibold">━━</span> Parasitic/Refl · <span className="text-amber-400 font-semibold">●</span> Feedpoint · <span className="text-fuchsia-400 font-semibold">◎</span> 3D Lobe</div>
            <CameraControls onReset={rebuild} />
          </div>
        </main>

        <aside className="w-96 bg-gray-900 border-l border-gray-800 flex flex-col shrink-0">
          <div className="flex border-b border-gray-800 text-xs font-medium">
            {(['patterns', 'sweep', 'match', 'line', 'choke'] as const).map(tab => (
              <button key={tab} onClick={() => setRightTab(tab)} className={`flex-1 py-2 ${rightTab === tab ? 'text-sky-400 border-b-2 border-sky-400' : 'text-gray-400 hover:text-gray-200'} cursor-pointer`}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>

          <div className="p-3 overflow-y-auto space-y-3 text-xs flex-1">
            {rightTab === 'patterns' && (
              <>
                <div className="bg-gray-950 border border-gray-800 rounded p-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-gray-200">Azimuth Slice (Top-Down)</span>
                    <span className="text-[11px] mono text-sky-300">{groundModel === 'free' ? 'Free Space (0°)' : `Elev: ${azElevSlice}°`}</span>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[11px] text-gray-400 shrink-0">Slice Elev:</span>
                    <input type="range" min="0" max="85" step="5" value={azElevSlice} onChange={e => setAzElevSlice(parseInt(e.target.value))} className="flex-1 accent-sky-500 cursor-pointer" />
                  </div>
                  <PolarPlot necOutput={necOutput} type="azimuth" sliceValue={azElevSlice} groundType={groundModel} frequencyMHz={frequencyMHz} />
                </div>

                <div className="bg-gray-950 border border-gray-800 rounded p-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-gray-200">Elevation Slice (Vertical)</span>
                    <span className="text-[11px] mono text-amber-300">{groundModel !== 'free' ? `TOA: ${necOutput?.pattern?.elevation.reduce((a, b) => a.gain > b.gain ? a : b)?.angle || 0}° · ${necOutput?.gainDbi.toFixed(1) || '—'} dBi` : `Free Space · ${necOutput?.gainDbi.toFixed(1) || '—'} dBi`}</span>
                  </div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[11px] text-gray-400 shrink-0">Slice Azim:</span>
                    <input type="range" min="0" max="180" step="15" value={elAzSlice} onChange={e => setElAzSlice(parseInt(e.target.value))} className="flex-1 accent-fuchsia-500 cursor-pointer" />
                    <span className="text-[11px] mono text-gray-300 w-9 text-right">{elAzSlice}°</span>
                  </div>
                  <PolarPlot necOutput={necOutput} type="elevation" sliceValue={elAzSlice} groundType={groundModel} frequencyMHz={frequencyMHz} />
                </div>
              </>
            )}

            {rightTab === 'sweep' && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <label className="text-gray-400"><span className="block mb-1">Start (MHz)</span><input type="number" step="0.05" value={sweepStart} onChange={e => setSweepStart(parseFloat(e.target.value))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" /></label>
                  <label className="text-gray-400"><span className="block mb-1">Stop (MHz)</span><input type="number" step="0.05" value={sweepStop} onChange={e => setSweepStop(parseFloat(e.target.value))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" /></label>
                  <label className="text-gray-400"><span className="block mb-1">Steps</span><input type="number" min="9" max="101" step="2" value={sweepSteps} onChange={e => setSweepSteps(parseInt(e.target.value))} className="w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white mono" /></label>
                </div>
                <SweepCharts sweepData={sweepData} sweepStart={sweepStart} sweepStop={sweepStop} />
              </>
            )}

            {rightTab === 'match' && (
              <MatchingCalculator frequencyMHz={frequencyMHz} defaultLoadZ={templateId === 'efhw' ? 2450 : 110} units={units} />
            )}

            {rightTab === 'line' && <CoaxCalculator frequencyMHz={frequencyMHz} />}
            {rightTab === 'choke' && <ChokeCalculator frequencyMHz={frequencyMHz} />}
          </div>
        </aside>
      </div>
    </div>
  );
}

export default App;