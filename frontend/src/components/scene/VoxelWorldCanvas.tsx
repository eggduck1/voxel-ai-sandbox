import React, { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useWorldStore } from '../../store/useWorldStore';
import { ChunkMesh } from './ChunkMesh';
import { AiAvatar } from './AiAvatar';
import { CameraRig } from './CameraRig';
import { WorldPropsMesh } from './WorldPropsMesh';
import { applyBayerDither } from '../../utils/ditherMaterial';

const TwilightSkyDome: React.FC = () => {
  const skyMat = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#17154a');
    grad.addColorStop(0.45, '#3b2d80');
    grad.addColorStop(0.75, '#9d4d9a');
    grad.addColorStop(1.0, '#e879a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return applyBayerDither(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: '#ffffff',
        emissiveIntensity: 0.85,
        side: THREE.BackSide,
        roughness: 1,
      }),
      { pixelScale: 3.0, levels: 6.0, strength: 0.95 }
    );
  }, []);

  return (
    <mesh material={skyMat}>
      <sphereGeometry args={[180, 24, 16]} />
    </mesh>
  );
};

export const VoxelWorldCanvas: React.FC = () => {
  const chunks = useWorldStore((s) => s.chunks);
  useWorldStore((s) => s.chunkListVersion);

  const chunkEntries = Array.from(chunks.entries());

  return (
    <div id="voxel-canvas-container" className="w-full h-full relative">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 52, near: 0.1, far: 450, position: [10, 21, 11] }}
      >
        <color attach="background" args={['#2b2166']} />
        <fog attach="fog" args={['#6e3b88', 42, 120]} />

        <TwilightSkyDome />

        {/* Twilight Violet-Indigo & Pink-Magenta Rim Lighting like Pino's World */}
        <hemisphereLight args={['#f5d0fe', '#1e1b4b', 0.95]} />
        <ambientLight intensity={0.35} color="#c7d2fe" />
        <directionalLight
          position={[32, 46, 24]}
          intensity={1.7}
          color="#e0e7ff"
          castShadow
          shadow-mapSize-width={2048}
          shadow-mapSize-height={2048}
          shadow-camera-near={5}
          shadow-camera-far={130}
          shadow-camera-left={-42}
          shadow-camera-right={42}
          shadow-camera-top={42}
          shadow-camera-bottom={-42}
          shadow-bias={-0.0005}
        />

        {/* Procedural Retro Dithered Chunks */}
        {chunkEntries.map(([key, entry]) => (
          <ChunkMesh key={key} cx={entry.cx} cz={entry.cz} version={entry.version} />
        ))}

        {/* Alley Dumpsters, Synth & Hidden Spray Cans */}
        <WorldPropsMesh />

        {/* Smooth Dithered Pino Kiwi Bird */}
        <AiAvatar />

        {/* Deep indigo horizon rim */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
          <planeGeometry args={[260, 260]} />
          <meshStandardMaterial color="#1b1854" roughness={0.9} />
        </mesh>

        <CameraRig />
      </Canvas>
    </div>
  );
};
