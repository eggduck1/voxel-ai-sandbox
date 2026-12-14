import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PointerLockControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { useWorldStore } from '../../store/useWorldStore';

export const CameraRig: React.FC = () => {
  const cameraMode = useWorldStore((s) => s.cameraMode);
  const setCameraMode = useWorldStore((s) => s.setCameraMode);
  const setPointerLocked = useWorldStore((s) => s.setPointerLocked);
  const agentPos = useWorldStore((s) => s.agent.position);

  const orbitRef = useRef<OrbitControlsImpl>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const targetVec = useRef(new THREE.Vector3());
  const forwardVec = useRef(new THREE.Vector3());
  const rightVec = useRef(new THREE.Vector3());

  const { camera } = useThree();

  // Keyboard listeners for WASD spectator flight & 'C' camera toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest(
          'input, textarea, select, [contenteditable="true"], [role="textbox"]'
        )
      ) {
        return;
      }

      if (e.code === 'KeyC') {
        const next = useWorldStore.getState().cameraMode === 'follow' ? 'spectator' : 'follow';
        if (next === 'follow' && document.pointerLockElement) {
          document.exitPointerLock();
        }
        setCameraMode(next);
        return;
      }

      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setCameraMode]);

  useFrame((_, delta) => {
    if (cameraMode === 'follow') {
      if (orbitRef.current) {
        targetVec.current.set(agentPos.x + 0.5, agentPos.y + 1.4, agentPos.z + 0.5);
        orbitRef.current.target.lerp(targetVec.current, Math.min(1, delta * 5));
        orbitRef.current.update();
      }
      return;
    }

    // Spectator Free-Cam WASD + Space/Shift flight
    const keys = keysRef.current;
    if (keys.size === 0) return;

    const boost = keys.has('KeyF') || keys.has('AltLeft') ? 2.4 : 1.0;
    const speed = 14 * boost * delta;

    camera.getWorldDirection(forwardVec.current);
    rightVec.current.crossVectors(forwardVec.current, camera.up).normalize();

    if (keys.has('KeyW') || keys.has('ArrowUp')) {
      camera.position.addScaledVector(forwardVec.current, speed);
    }
    if (keys.has('KeyS') || keys.has('ArrowDown')) {
      camera.position.addScaledVector(forwardVec.current, -speed);
    }
    if (keys.has('KeyD') || keys.has('ArrowRight')) {
      camera.position.addScaledVector(rightVec.current, speed);
    }
    if (keys.has('KeyA') || keys.has('ArrowLeft')) {
      camera.position.addScaledVector(rightVec.current, -speed);
    }
    if (keys.has('Space') || keys.has('KeyE')) {
      camera.position.y += speed;
    }
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyQ')) {
      camera.position.y -= speed;
    }
  });

  if (cameraMode === 'spectator') {
    return (
      <PointerLockControls
        selector="#voxel-canvas-container"
        onLock={() => setPointerLocked(true)}
        onUnlock={() => setPointerLocked(false)}
      />
    );
  }

  return (
    <OrbitControls
      ref={orbitRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={4}
      maxDistance={55}
      maxPolarAngle={Math.PI / 2 - 0.05}
    />
  );
};
