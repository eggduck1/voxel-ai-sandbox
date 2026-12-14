import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { useWorldStore } from '../../store/useWorldStore';
import { applyBayerDither } from '../../utils/ditherMaterial';

export const AiAvatar: React.FC = () => {
  const agent = useWorldStore((s) => s.agent);
  const agentPath = useWorldStore((s) => s.agentPath);

  const rootRef = useRef<THREE.Group>(null);
  const bodyTiltRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);

  const targetPos = useRef(
    new THREE.Vector3(agent.position.x + 0.5, agent.position.y, agent.position.z + 0.5)
  );
  targetPos.current.set(agent.position.x + 0.5, agent.position.y, agent.position.z + 0.5);

  const { kiwiBodyMat, kiwiBeakMat, kiwiLegMat, eyeMat } = useMemo(() => {
    const body = applyBayerDither(
      new THREE.MeshStandardMaterial({
        color: '#4f46e5', // Iconic indigo-violet dithered kiwi body from video
        roughness: 0.72,
        metalness: 0.08,
      }),
      { pixelScale: 2.2, levels: 5.0, strength: 1.0 }
    );
    const beak = applyBayerDither(
      new THREE.MeshStandardMaterial({
        color: '#a5b4fc',
        roughness: 0.55,
        metalness: 0.1,
      }),
      { pixelScale: 2.2, levels: 5.0, strength: 0.85 }
    );
    const leg = applyBayerDither(
      new THREE.MeshStandardMaterial({
        color: '#818cf8',
        roughness: 0.65,
      }),
      { pixelScale: 2.2, levels: 5.0, strength: 0.8 }
    );
    const eye = new THREE.MeshStandardMaterial({
      color: '#1e1b4b',
      roughness: 0.15,
      metalness: 0.3,
    });
    return { kiwiBodyMat: body, kiwiBeakMat: beak, kiwiLegMat: leg, eyeMat: eye };
  }, []);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const grp = rootRef.current;
    if (!grp) return;

    const prevX = grp.position.x;
    const prevZ = grp.position.z;

    grp.position.lerp(targetPos.current, Math.min(1, delta * 9));

    let diff = agent.rotationY - grp.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    grp.rotation.y += diff * Math.min(1, delta * 10);

    const speed =
      Math.hypot(grp.position.x - prevX, grp.position.z - prevZ) / Math.max(delta, 0.001);
    const isMoving = agent.activity === 'moving' || speed > 0.25;

    if (leftLegRef.current && rightLegRef.current) {
      if (isMoving) {
        const swing = Math.sin(t * 14) * 0.55;
        leftLegRef.current.rotation.x = swing;
        rightLegRef.current.rotation.x = -swing;
      } else {
        leftLegRef.current.rotation.x = THREE.MathUtils.lerp(
          leftLegRef.current.rotation.x,
          0,
          delta * 10
        );
        rightLegRef.current.rotation.x = THREE.MathUtils.lerp(
          rightLegRef.current.rotation.x,
          0,
          delta * 10
        );
      }
    }

    if (bodyTiltRef.current) {
      if (isMoving) {
        bodyTiltRef.current.position.y = Math.abs(Math.sin(t * 14)) * 0.07;
        bodyTiltRef.current.rotation.z = Math.sin(t * 14) * 0.08;
      } else if (agent.activity === 'building') {
        bodyTiltRef.current.position.y = Math.abs(Math.sin(t * 9)) * 0.04;
        bodyTiltRef.current.rotation.x = Math.sin(t * 9) * 0.14;
      } else {
        bodyTiltRef.current.position.y = Math.sin(t * 2.5) * 0.025;
        bodyTiltRef.current.rotation.z = THREE.MathUtils.lerp(
          bodyTiltRef.current.rotation.z,
          0,
          delta * 8
        );
        bodyTiltRef.current.rotation.x = THREE.MathUtils.lerp(
          bodyTiltRef.current.rotation.x,
          0,
          delta * 8
        );
      }
    }

    if (headRef.current) {
      if (agent.activity === 'thinking' || agent.activity === 'searching') {
        headRef.current.rotation.z = Math.sin(t * 3.0) * 0.16;
        headRef.current.rotation.x = 0.06 + Math.cos(t * 2.2) * 0.08;
      } else {
        headRef.current.rotation.z = THREE.MathUtils.lerp(headRef.current.rotation.z, 0, delta * 6);
        headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, 0, delta * 6);
      }
    }
  });

  return (
    <>
      {agentPath.map((node, idx) => (
        <mesh
          key={`${node.x}-${node.y}-${node.z}-${idx}`}
          position={[node.x + 0.5, node.y + 0.08, node.z + 0.5]}
        >
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshBasicMaterial color="#fef08a" transparent opacity={0.75} />
        </mesh>
      ))}

      <group
        ref={rootRef}
        position={[agent.position.x + 0.5, agent.position.y, agent.position.z + 0.5]}
      >
        {/* Subtle rim light to accentuate Bayer stippling on Pino's curved back */}
        <pointLight position={[0.4, 1.8, 0.5]} color="#f5d0fe" intensity={1.3} distance={6} />

        {/* Slender Bird Legs & 3-toed Feet */}
        <group ref={leftLegRef} position={[-0.14, 0.34, -0.04]}>
          <mesh position={[0, -0.16, 0]} material={kiwiLegMat} castShadow>
            <cylinderGeometry args={[0.032, 0.028, 0.34, 8]} />
          </mesh>
          <mesh position={[0, -0.33, 0.07]} material={kiwiLegMat} castShadow>
            <boxGeometry args={[0.11, 0.035, 0.2]} />
          </mesh>
        </group>

        <group ref={rightLegRef} position={[0.14, 0.34, -0.04]}>
          <mesh position={[0, -0.16, 0]} material={kiwiLegMat} castShadow>
            <cylinderGeometry args={[0.032, 0.028, 0.34, 8]} />
          </mesh>
          <mesh position={[0, -0.33, 0.07]} material={kiwiLegMat} castShadow>
            <boxGeometry args={[0.11, 0.035, 0.2]} />
          </mesh>
        </group>

        {/* Smooth Sculpted Kiwi Body & Head */}
        <group ref={bodyTiltRef}>
          {/* Pear-shaped kiwi torso */}
          <mesh
            position={[0, 0.62, -0.12]}
            rotation={[-0.22, 0, 0]}
            scale={[0.42, 0.4, 0.56]}
            material={kiwiBodyMat}
            castShadow
          >
            <sphereGeometry args={[1, 20, 16]} />
          </mesh>

          {/* Head blended seamlessly at the front-top of the pear body */}
          <group ref={headRef} position={[0, 0.86, 0.24]}>
            <mesh scale={[0.27, 0.26, 0.29]} material={kiwiBodyMat} castShadow>
              <sphereGeometry args={[1, 18, 14]} />
            </mesh>

            {/* Big Expressive Rounded Eyes */}
            <group position={[-0.18, 0.05, 0.14]}>
              <mesh material={kiwiBeakMat}>
                <sphereGeometry args={[0.075, 12, 12]} />
              </mesh>
              <mesh position={[-0.02, 0, 0.045]} material={eyeMat}>
                <sphereGeometry args={[0.045, 10, 10]} />
              </mesh>
            </group>
            <group position={[0.18, 0.05, 0.14]}>
              <mesh material={kiwiBeakMat}>
                <sphereGeometry args={[0.075, 12, 12]} />
              </mesh>
              <mesh position={[0.02, 0, 0.045]} material={eyeMat}>
                <sphereGeometry args={[0.045, 10, 10]} />
              </mesh>
            </group>

            {/* Signature Long Slender Tapered Kiwi Beak angled down like the video */}
            <mesh
              position={[0, -0.11, 0.48]}
              rotation={[Math.PI / 2 + 0.26, 0, 0]}
              material={kiwiBeakMat}
              castShadow
            >
              <coneGeometry args={[0.055, 0.62, 12]} />
            </mesh>
          </group>
        </group>

        {/* Scalloped Cream/Yellow Comic Thought Cloud above Pino's head */}
        <Html position={[0, 1.75, 0]} center distanceFactor={14} zIndexRange={[10, 0]}>
          <div className="pointer-events-none flex flex-col items-center gap-1 w-56">
            {agent.currentThought && (
              <div className="relative rounded-[22px] border-2 border-[#2b2142] bg-[#fef3c7] px-3 py-1.5 text-[11px] font-medium leading-snug text-[#231b35] shadow-md text-center">
                {agent.currentThought.length > 92
                  ? `${agent.currentThought.slice(0, 89)}...`
                  : agent.currentThought}
                <div className="mx-auto mt-1 flex flex-col items-center gap-0.5">
                  <span className="block h-1.5 w-1.5 rounded-full border border-[#2b2142] bg-[#fef3c7]" />
                  <span className="block h-1 w-1 rounded-full border border-[#2b2142] bg-[#fef3c7]" />
                </div>
              </div>
            )}
          </div>
        </Html>
      </group>
    </>
  );
};
