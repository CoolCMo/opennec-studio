import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import type { Wire, NECOutput } from '../types/antenna';

interface Viewer3DProps {
  wires: Wire[];
  feedPoint: { x: number; y: number; z: number };
  necOutput: NECOutput | null;
  showPattern: boolean;
  showGrid: boolean;
  groundType: string;
  frequencyMHz: number;
  onCameraReset: () => void;
}

function AntennaWire({ wire, isParasitic, radius }: { wire: Wire; isParasitic: boolean; radius: number }) {
  const p1 = new THREE.Vector3(wire.x1, wire.y1, wire.z1);
  const p2 = new THREE.Vector3(wire.x2, wire.y2, wire.z2);
  const len = p1.distanceTo(p2);
  if (len < 1e-4) return null;

  const tubeRadius = Math.max(0.05, radius * 1000);
  const mid = p1.clone().add(p2).multiplyScalar(0.5);
  const dir = p2.clone().sub(p1).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const euler = new THREE.Euler().setFromQuaternion(quat);

  const color = isParasitic ? 0x94a3b8 : 0x38bdf8;
  const emissive = isParasitic ? 0x334155 : 0x0284c7;

  const geometry = useMemo(() => new THREE.CylinderGeometry(tubeRadius, tubeRadius, len, 12), [tubeRadius, len]);
  const capGeometry = useMemo(() => new THREE.SphereGeometry(tubeRadius * 1.15, 10, 10), [tubeRadius]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.25 }), [color, emissive]);
  const capMaterial = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.35 }), [color, emissive]);

  return (
    <group position={[mid.x, mid.y, mid.z]} rotation={[euler.x, euler.y, euler.z]}>
      <mesh geometry={geometry} material={material} />
      <mesh geometry={capGeometry} material={capMaterial} position={[0, -len / 2, 0]} />
      <mesh geometry={capGeometry} material={capMaterial} position={[0, len / 2, 0]} />
    </group>
  );
}

function RadiationLobe({ necOutput, feedPoint, maxSpan, showPattern, groundType }: { necOutput: NECOutput | null; feedPoint: { x: number; y: number; z: number }; maxSpan: number; showPattern: boolean; groundType: string }) {
  const geometryRef = useRef<THREE.SphereGeometry>(null);

  useFrame(() => {
    if (!showPattern || !necOutput?.pattern || !geometryRef.current) return;

    const lobeScale = Math.max(2.0, maxSpan * 0.68);
    const points = necOutput.pattern.azimuth.length > 0 ? necOutput.pattern.azimuth : necOutput.pattern.elevation;
    const position = geometryRef.current.attributes.position;

    for (let i = 0; i < position.count; i++) {
      const vx = position.getX(i);
      const vy = position.getY(i);
      const vz = position.getZ(i);
      const rNorm = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / rNorm;
      const ny = vy / rNorm;
      const nz = vz / rNorm;

      let gain = 1;
      if (points.length > 0) {
        const az = Math.atan2(nx, nz);
        const el = Math.asin(Math.max(-1, Math.min(1, ny)));
        const azDeg = (az * 180 / Math.PI + 360) % 360;
        const elDeg = el * 180 / Math.PI;

        const azIdx = Math.round(azDeg / 5) % 72;
        const elIdx = Math.round((elDeg + 90) / 2);
        if (azIdx >= 0 && azIdx < points.length) {
          const db = points[azIdx].gain;
          gain = Math.max(0.05, Math.pow(10, db / 20));
        }
      }

      if (groundType !== 'free' && ny < -0.05) gain *= 0.15;
      const rad = Math.max(0.05, gain * lobeScale);
      position.setXYZ(i, nx * rad, ny * rad, nz * rad);
    }
    geometryRef.current.attributes.position.needsUpdate = true;
    geometryRef.current.computeVertexNormals();
  });

  if (!showPattern || !necOutput?.pattern) return null;

  const geometry = useMemo(() => new THREE.SphereGeometry(1, 48, 32), []);

  useFrame(() => {
    if (!showPattern || !necOutput?.pattern) return;

    const lobeScale = Math.max(2.0, maxSpan * 0.68);
    const points = necOutput.pattern.azimuth.length > 0 ? necOutput.pattern.azimuth : necOutput.pattern.elevation;
    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
      const vx = position.getX(i);
      const vy = position.getY(i);
      const vz = position.getZ(i);
      const rNorm = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / rNorm;
      const ny = vy / rNorm;
      const nz = vz / rNorm;

      let gain = 1;
      if (points.length > 0) {
        const az = Math.atan2(nx, nz);
        const el = Math.asin(Math.max(-1, Math.min(1, ny)));
        const azDeg = (az * 180 / Math.PI + 360) % 360;
        const elDeg = el * 180 / Math.PI;

        const azIdx = Math.round(azDeg / 5) % 72;
        const elIdx = Math.round((elDeg + 90) / 2);
        if (azIdx >= 0 && azIdx < points.length) {
          const db = points[azIdx].gain;
          gain = Math.max(0.05, Math.pow(10, db / 20));
        }
      }

      if (groundType !== 'free' && ny < -0.05) gain *= 0.15;
      const rad = Math.max(0.05, gain * lobeScale);
      position.setXYZ(i, nx * rad, ny * rad, nz * rad);
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  });

  return (
    <mesh position={[feedPoint.x, feedPoint.y, feedPoint.z]} geometry={geometry}>
      <meshBasicMaterial color={0xe879f9} wireframe transparent opacity={0.3} />
    </mesh>
  );
}

function GroundGrid({ maxSpan }: { maxSpan: number }) {
  const size = Math.max(60, maxSpan * 3);
  return <gridHelper args={[size, 30, 0x334155, 0x172033]} />;
}

function FeedpointMarker({ position }: { position: { x: number; y: number; z: number } }) {
  return (
    <mesh position={[position.x, position.y, position.z]}>
      <sphereGeometry args={[0.2, 18, 18]} />
      <meshBasicMaterial color={0xfbbf24} />
    </mesh>
  );
}

function MastLine({ feedPoint, showGrid }: { feedPoint: { x: number; y: number; z: number }; showGrid: boolean }) {
  if (!showGrid || feedPoint.y <= 0.1) return null;
  const points = useMemo(() => [
    new THREE.Vector3(feedPoint.x, 0, feedPoint.z),
    new THREE.Vector3(feedPoint.x, feedPoint.y, feedPoint.z),
  ], [feedPoint]);

  return (
    <line>
      <bufferGeometry setFromPoints={points} />
      <lineBasicMaterial color={0x22c55e} transparent opacity={0.55} />
    </line>
  );
}

function MoxonInsulators({ wires }: { wires: Wire[] }) {
  if (wires.length < 7) return null;
  const dL = wires[2];
  const rL = wires[5];
  const dR = wires[3];
  const rR = wires[6];

  const points1 = useMemo(() => [
    new THREE.Vector3(dL.x2, dL.y2, dL.z2),
    new THREE.Vector3(rL.x2, rL.y2, rL.z2),
  ], [dL, rL]);

  const points2 = useMemo(() => [
    new THREE.Vector3(dR.x2, dR.y2, dR.z2),
    new THREE.Vector3(rR.x2, rR.y2, rR.z2),
  ], [dR, rR]);

  return (
    <group>
      <line>
        <bufferGeometry setFromPoints={points1} />
        <lineBasicMaterial color={0xf43f5e} transparent opacity={0.75} />
      </line>
      <line>
        <bufferGeometry setFromPoints={points2} />
        <lineBasicMaterial color={0xf43f5e} transparent opacity={0.75} />
      </line>
    </group>
  );
}

function YagiBoom({ wires, frequencyMHz }: { wires: Wire[]; frequencyMHz: number }) {
  if (wires.length < 4) return null;
  const zMin = Math.min(...wires.map(w => Math.min(w.z1, w.z2)));
  const zMax = Math.max(...wires.map(w => Math.max(w.z1, w.z2)));
  const y = wires[0]?.y1 || 10;

  const points = useMemo(() => [
    new THREE.Vector3(0, y, zMin),
    new THREE.Vector3(0, y, zMax),
  ], [y, zMin, zMax]);

  return (
    <line>
      <bufferGeometry setFromPoints={points} />
      <lineBasicMaterial color={0x64748b} />
    </line>
  );
}

export function Viewer3D({ wires, feedPoint, necOutput, showPattern, showGrid, groundType, frequencyMHz, onCameraReset }: Viewer3DProps) {
  const maxSpan = Math.max(4, ...wires.flatMap(w => [Math.abs(w.x1), Math.abs(w.x2), Math.abs(w.y1), Math.abs(w.y2), Math.abs(w.z1), Math.abs(w.z2)]));
  const isParasitic = (label: string) => /reflector|director|radial/i.test(label);

  const { camera } = useThree();

  const handleReset = () => {
    camera.position.set(18, 14, 22);
    camera.lookAt(0, 6, 0);
    onCameraReset();
  };

  return (
    <Canvas
      camera={{ position: [18, 14, 22], fov: 45 }}
      onCreated={({ gl }) => { gl.setPixelRatio(Math.min(window.devicePixelRatio, 2)); }}
      style={{ width: '100%', height: '100%', touchAction: 'none' }}
    >
      <color attach="background" args={['#090d16']} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[20, 30, 25]} intensity={1.4} />
      <directionalLight position={[-20, 12, -20]} intensity={0.7} color={0x7dd3fc} />

      {showGrid && <GroundGrid maxSpan={maxSpan} />}
      <MoxonInsulators wires={wires} />
      <YagiBoom wires={wires} frequencyMHz={frequencyMHz} />
      <MastLine feedPoint={feedPoint} showGrid={showGrid} />
      <FeedpointMarker position={feedPoint} />

      <group>
        {wires.map(w => (
          <AntennaWire key={w.id} wire={w} isParasitic={isParasitic(w.label)} radius={w.radius} />
        ))}
      </group>

      <RadiationLobe necOutput={necOutput} feedPoint={feedPoint} maxSpan={maxSpan} showPattern={showPattern} groundType={groundType} />

      <OrbitControls enableDamping target={[0, 6, 0]} />
    </Canvas>
  );
}

export function CameraControls({ onReset }: { onReset: () => void }) {
  return (
    <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 bg-gray-900/90 backdrop-blur border border-gray-700/80 rounded-lg p-1.5 text-xs shadow">
      <button onClick={onReset} className="px-2 py-1 rounded hover:bg-gray-800 text-sky-300 cursor-pointer">Fit</button>
      <div className="h-4 w-px bg-gray-700 mx-0.5" />
      <label className="flex items-center gap-1.5 px-1.5 text-gray-300 cursor-pointer">
        <input type="checkbox" checked className="accent-fuchsia-500 rounded" /> 3D Lobe
      </label>
      <label className="flex items-center gap-1.5 px-1.5 text-gray-300 cursor-pointer">
        <input type="checkbox" checked className="accent-sky-500 rounded" /> Ground Grid
      </label>
    </div>
  );
}