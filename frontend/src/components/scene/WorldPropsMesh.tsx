import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useWorldStore } from '../../store/useWorldStore';
import { WorldProp } from '../../types/world';
import { applyBayerDither } from '../../utils/ditherMaterial';

const PropItem: React.FC<{ prop: WorldProp }> = ({ prop }) => {
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.position.y = prop.position.y + 0.32 + Math.sin(t * 2.5 + prop.position.x) * 0.06;
    ref.current.rotation.y = t * 1.4;
  });

  if (prop.found) return null;

  return (
    <group
      ref={ref}
      position={[prop.position.x + 0.5, prop.position.y + 0.32, prop.position.z + 0.5]}
    >
      <mesh castShadow>
        <cylinderGeometry
          args={prop.kind === 'spray_can' ? [0.13, 0.13, 0.4, 10] : [0.18, 0.15, 0.28, 10]}
        />
        <meshStandardMaterial
          color={prop.color}
          emissive={prop.color}
          emissiveIntensity={0.5}
          roughness={0.35}
        />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <cylinderGeometry args={[0.055, 0.07, 0.08, 8]} />
        <meshStandardMaterial color="#fef3c7" roughness={0.3} />
      </mesh>
      <pointLight color={prop.color} intensity={0.8} distance={4} />
      <Html position={[0, 0.52, 0]} center distanceFactor={15}>
        <div className="pointer-events-none whitespace-nowrap rounded-full border border-[#2b2142] bg-[#fbf3df] px-2 py-0.5 text-[9px] font-mono font-semibold text-[#231b35] shadow">
          {prop.label}
        </div>
      </Html>
    </group>
  );
};

/**
 * Retro dithered alley dumpsters & synth keyboard from Pino's town videos.
 */
const TownAlleyProps: React.FC = () => {
  const dumpsterMat = useMemo(
    () =>
      applyBayerDither(
        new THREE.MeshStandardMaterial({
          color: '#1e293b',
          roughness: 0.75,
          metalness: 0.2,
        })
      ),
    []
  );
  const lidMat = useMemo(
    () =>
      applyBayerDither(
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          roughness: 0.8,
        })
      ),
    []
  );
  const synthMat = useMemo(
    () =>
      applyBayerDither(
        new THREE.MeshStandardMaterial({
          color: '#312e81',
          roughness: 0.5,
          metalness: 0.3,
        })
      ),
    []
  );

  return (
    <group>
      {/* Alley Dumpster #1 beside the brick studio wall */}
      <group position={[-8.8, 14, -4.4]}>
        <mesh position={[0, 0.55, 0]} material={dumpsterMat} castShadow receiveShadow>
          <boxGeometry args={[1.4, 1.1, 1.9]} />
        </mesh>
        <mesh position={[-0.08, 1.22, 0]} rotation={[0, 0, 0.28]} material={lidMat} castShadow>
          <boxGeometry args={[1.45, 0.12, 1.95]} />
        </mesh>
      </group>

      {/* Alley Dumpster #2 */}
      <group position={[-8.8, 14, -2.0]}>
        <mesh position={[0, 0.55, 0]} material={dumpsterMat} castShadow receiveShadow>
          <boxGeometry args={[1.4, 1.1, 1.9]} />
        </mesh>
        <mesh position={[0, 1.14, 0]} material={lidMat} castShadow>
          <boxGeometry args={[1.44, 0.1, 1.94]} />
        </mesh>
      </group>

      {/* Pino's Synth Keyboard in the town plaza ("Pino is at the synth") */}
      <group position={[2.2, 14, -2.2]} rotation={[0, -0.35, 0]}>
        <mesh position={[-0.55, 0.38, 0]} material={lidMat} castShadow>
          <boxGeometry args={[0.08, 0.76, 0.5]} />
        </mesh>
        <mesh position={[0.55, 0.38, 0]} material={lidMat} castShadow>
          <boxGeometry args={[0.08, 0.76, 0.5]} />
        </mesh>
        <mesh position={[0, 0.78, 0]} material={synthMat} castShadow>
          <boxGeometry args={[1.4, 0.14, 0.58]} />
        </mesh>
        <mesh position={[0, 0.86, 0.08]}>
          <boxGeometry args={[1.15, 0.04, 0.24]} />
          <meshStandardMaterial color="#fef3c7" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
};

export const WorldPropsMesh: React.FC = () => {
  const props = useWorldStore((s) => s.props);
  return (
    <group>
      <TownAlleyProps />
      {props.map((p) => (
        <PropItem key={p.id} prop={p} />
      ))}
    </group>
  );
};
