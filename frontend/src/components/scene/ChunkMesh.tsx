import React, { useMemo } from 'react';
import * as THREE from 'three';
import { BLOCK_TYPE_TO_ID, CHUNK_SIZE, WORLD_HEIGHT } from '../../types/world';
import { useWorldStore } from '../../store/useWorldStore';
import {
  applyBayerDither,
  createBrickTexture,
  createSidewalkTileTexture,
} from '../../utils/ditherMaterial';

interface ChunkMeshProps {
  cx: number;
  cz: number;
  version: number;
}

const AIR_ID = BLOCK_TYPE_TO_ID.air;
const WATER_ID = BLOCK_TYPE_TO_ID.water;
const GLASS_ID = BLOCK_TYPE_TO_ID.glass;
const CRYSTAL_ID = BLOCK_TYPE_TO_ID.crystal;
const STONE_ID = BLOCK_TYPE_TO_ID.stone;
const WOOD_ID = BLOCK_TYPE_TO_ID.wood;

// Retro twilight indigo / plum / sakura palette matching Pino's World
const BLOCK_COLORS: Record<number, [number, number, number]> = {
  [BLOCK_TYPE_TO_ID.grass]: [0.22, 0.25, 0.58], // Twilight indigo meadow
  [BLOCK_TYPE_TO_ID.dirt]: [0.25, 0.2, 0.45],
  [BLOCK_TYPE_TO_ID.stone]: [0.95, 0.96, 1.0], // Tinted by cobalt sidewalk tile texture
  [BLOCK_TYPE_TO_ID.wood]: [0.95, 0.9, 0.98], // Tinted by plum brick texture
  [BLOCK_TYPE_TO_ID.leaves]: [0.96, 0.46, 0.82], // Sakura cherry-blossom pink
  [BLOCK_TYPE_TO_ID.glass]: [0.72, 0.82, 1.0],
  [BLOCK_TYPE_TO_ID.water]: [0.16, 0.2, 0.65],
  [BLOCK_TYPE_TO_ID.crystal]: [0.98, 0.86, 0.35],
};

// Shared retro dithered materials created once
let sharedMaterials: {
  opaque: THREE.MeshStandardMaterial;
  tile: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  translucent: THREE.MeshStandardMaterial;
  crystal: THREE.MeshStandardMaterial;
} | null = null;

function getMaterials() {
  if (sharedMaterials) return sharedMaterials;

  const tileTex = createSidewalkTileTexture();
  const brickTex = createBrickTexture();

  sharedMaterials = {
    opaque: applyBayerDither(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.82,
        metalness: 0.08,
      })
    ),
    tile: applyBayerDither(
      new THREE.MeshStandardMaterial({
        map: tileTex,
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.12,
      })
    ),
    brick: applyBayerDither(
      new THREE.MeshStandardMaterial({
        map: brickTex,
        vertexColors: true,
        roughness: 0.85,
        metalness: 0.05,
      })
    ),
    translucent: new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      roughness: 0.18,
      metalness: 0.12,
      depthWrite: false,
    }),
    crystal: applyBayerDither(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        emissive: '#fbbf24',
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.2,
      })
    ),
  };

  return sharedMaterials;
}

const FACES: Array<{
  dir: [number, number, number];
  corners: Array<[number, number, number]>;
  uvs: Array<[number, number]>;
  shade: number;
}> = [
  {
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 1.0,
  },
  {
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.55,
  },
  {
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.8,
  },
  {
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.74,
  },
  {
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.88,
  },
  {
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.7,
  },
];

interface GeometryBuffers {
  positions: number[];
  normals: number[];
  colors: number[];
  uvs: number[];
  indices: number[];
}

function createBuffers(): GeometryBuffers {
  return { positions: [], normals: [], colors: [], uvs: [], indices: [] };
}

function pushFace(
  buf: GeometryBuffers,
  wx: number,
  wy: number,
  wz: number,
  face: (typeof FACES)[number],
  r: number,
  g: number,
  b: number,
  topOffset = 0,
  uvScale = 1
) {
  const baseIdx = buf.positions.length / 3;
  for (let i = 0; i < 4; i++) {
    const [cx, cy, cz] = face.corners[i];
    const [u, v] = face.uvs[i];
    const yAdjust = cy === 1 ? topOffset : 0;
    buf.positions.push(wx + cx, wy + cy + yAdjust, wz + cz);
    buf.normals.push(face.dir[0], face.dir[1], face.dir[2]);
    buf.colors.push(r, g, b);
    buf.uvs.push(u * uvScale, v * uvScale);
  }
  buf.indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
}

function buildBufferGeometry(buf: GeometryBuffers): THREE.BufferGeometry | null {
  if (buf.positions.length === 0) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geom.setIndex(buf.indices);
  geom.computeBoundingSphere();
  return geom;
}

function isOpaque(id: number): boolean {
  return id !== AIR_ID && id !== WATER_ID && id !== GLASS_ID;
}

export const ChunkMesh: React.FC<ChunkMeshProps> = React.memo(({ cx, cz, version }) => {
  const getBlockIdAt = useWorldStore((s) => s.getBlockIdAt);
  const mats = useMemo(() => getMaterials(), []);

  const { opaqueGeom, tileGeom, brickGeom, translucentGeom, crystalGeom } = useMemo(() => {
    const opaqueBuf = createBuffers();
    const tileBuf = createBuffers();
    const brickBuf = createBuffers();
    const translucentBuf = createBuffers();
    const crystalBuf = createBuffers();

    const startX = cx * CHUNK_SIZE;
    const startZ = cz * CHUNK_SIZE;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = startX + lx;
        const wz = startZ + lz;
        for (let wy = 0; wy < WORLD_HEIGHT; wy++) {
          const id = getBlockIdAt(wx, wy, wz);
          if (id === AIR_ID) continue;

          const baseColor = BLOCK_COLORS[id] ?? [0.8, 0.8, 0.8];
          const hash = (((wx * 73856093) ^ (wy * 19349663) ^ (wz * 83492791)) & 0xff) / 255;
          const jitter = 0.94 + hash * 0.1;

          for (let f = 0; f < FACES.length; f++) {
            const face = FACES[f];
            const nx = wx + face.dir[0];
            const ny = wy + face.dir[1];
            const nz = wz + face.dir[2];
            const neighborId = getBlockIdAt(nx, ny, nz);

            if (id === CRYSTAL_ID) {
              if (neighborId === CRYSTAL_ID || isOpaque(neighborId)) continue;
              const shade = face.shade * jitter;
              pushFace(
                crystalBuf,
                wx,
                wy,
                wz,
                face,
                Math.min(1, baseColor[0] * shade),
                Math.min(1, baseColor[1] * shade),
                Math.min(1, baseColor[2] * shade)
              );
            } else if (id === WATER_ID || id === GLASS_ID) {
              if (neighborId === id || isOpaque(neighborId)) continue;
              const shade = face.shade;
              const topDrop = id === WATER_ID && getBlockIdAt(wx, wy + 1, wz) === AIR_ID ? -0.14 : 0;
              pushFace(
                translucentBuf,
                wx,
                wy,
                wz,
                face,
                baseColor[0] * shade,
                baseColor[1] * shade,
                baseColor[2] * shade,
                topDrop
              );
            } else if (id === STONE_ID) {
              if (isOpaque(neighborId)) continue;
              const shade = face.shade;
              pushFace(
                tileBuf,
                wx,
                wy,
                wz,
                face,
                baseColor[0] * shade,
                baseColor[1] * shade,
                baseColor[2] * shade,
                0,
                0.5 // 2x2 blocks per sidewalk tile grid square!
              );
            } else if (id === WOOD_ID) {
              if (isOpaque(neighborId)) continue;
              const shade = face.shade * jitter;
              pushFace(
                brickBuf,
                wx,
                wy,
                wz,
                face,
                baseColor[0] * shade,
                baseColor[1] * shade,
                baseColor[2] * shade
              );
            } else {
              if (isOpaque(neighborId)) continue;
              let r = baseColor[0];
              let g = baseColor[1];
              let b = baseColor[2];
              if (id === BLOCK_TYPE_TO_ID.grass && f !== 0) {
                r = 0.22;
                g = 0.19;
                b = 0.44;
              }
              const shade = face.shade * jitter;
              pushFace(
                opaqueBuf,
                wx,
                wy,
                wz,
                face,
                Math.min(1, r * shade),
                Math.min(1, g * shade),
                Math.min(1, b * shade)
              );
            }
          }
        }
      }
    }

    return {
      opaqueGeom: buildBufferGeometry(opaqueBuf),
      tileGeom: buildBufferGeometry(tileBuf),
      brickGeom: buildBufferGeometry(brickBuf),
      translucentGeom: buildBufferGeometry(translucentBuf),
      crystalGeom: buildBufferGeometry(crystalBuf),
    };
  }, [cx, cz, version, getBlockIdAt]);

  return (
    <group>
      {opaqueGeom && <mesh geometry={opaqueGeom} material={mats.opaque} castShadow receiveShadow />}
      {tileGeom && <mesh geometry={tileGeom} material={mats.tile} castShadow receiveShadow />}
      {brickGeom && <mesh geometry={brickGeom} material={mats.brick} castShadow receiveShadow />}
      {translucentGeom && <mesh geometry={translucentGeom} material={mats.translucent} />}
      {crystalGeom && <mesh geometry={crystalGeom} material={mats.crystal} />}
    </group>
  );
});
