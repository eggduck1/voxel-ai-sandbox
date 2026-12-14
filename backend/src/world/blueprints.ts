import { BlockType, RelativeBlock } from './types.js';

export type BlueprintName =
  | 'cottage'
  | 'watchtower'
  | 'glass_pavilion'
  | 'crystal_monument'
  | 'arch_bridge';

export const BUILTIN_BLUEPRINTS: BlueprintName[] = [
  'cottage',
  'watchtower',
  'glass_pavilion',
  'crystal_monument',
  'arch_bridge',
];

function pushUnique(map: Map<string, RelativeBlock>, dx: number, dy: number, dz: number, block_type: BlockType) {
  map.set(`${dx},${dy},${dz}`, { dx, dy, dz, block_type });
}

export function getBlueprintBlocks(name: string): RelativeBlock[] | null {
  const blocks = new Map<string, RelativeBlock>();
  const key = name.toLowerCase().trim();

  if (key === 'cottage') {
    // 5x4x5 cozy stone/wood cottage with glass windows and crystal lantern
    for (let x = 0; x < 5; x++) {
      for (let z = 0; z < 5; z++) {
        pushUnique(blocks, x, 0, z, 'stone');
      }
    }
    for (let y = 1; y <= 3; y++) {
      for (let x = 0; x < 5; x++) {
        for (let z = 0; z < 5; z++) {
          const isEdge = x === 0 || x === 4 || z === 0 || z === 4;
          if (!isEdge) continue;
          const isCorner = (x === 0 || x === 4) && (z === 0 || z === 4);
          // Doorway at front center (x=2, z=0, y=1..2)
          if (z === 0 && x === 2 && y <= 2) continue;
          // Windows on side walls at y=2
          if (y === 2 && ((z === 2 && (x === 0 || x === 4)) || (x === 2 && z === 4))) {
            pushUnique(blocks, x, y, z, 'glass');
          } else {
            pushUnique(blocks, x, y, z, isCorner ? 'wood' : 'stone');
          }
        }
      }
    }
    // Pitched wood roof
    for (let x = -1; x <= 5; x++) {
      for (let z = -1; z <= 5; z++) {
        if (x >= 0 && x <= 4 && z >= 0 && z <= 4) {
          pushUnique(blocks, x, 4, z, 'wood');
        }
      }
    }
    for (let x = 1; x <= 3; x++) {
      for (let z = 1; z <= 3; z++) {
        pushUnique(blocks, x, 5, z, 'wood');
      }
    }
    pushUnique(blocks, 2, 1, 2, 'crystal');
    return Array.from(blocks.values());
  }

  if (key === 'watchtower') {
    // 3x9x3 stone & crystal beacon tower
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 3; x++) {
        for (let z = 0; z < 3; z++) {
          const isEdge = x === 0 || x === 2 || z === 0 || z === 2;
          if (!isEdge && y > 0 && y < 7) continue;
          if (z === 0 && x === 1 && (y === 1 || y === 2)) continue;
          if (y === 4 && x === 1 && (z === 0 || z === 2)) {
            pushUnique(blocks, x, y, z, 'glass');
          } else {
            pushUnique(blocks, x, y, z, y % 3 === 0 ? 'wood' : 'stone');
          }
        }
      }
    }
    // Battlements & glowing crystal top
    for (let x = -1; x <= 3; x++) {
      for (let z = -1; z <= 3; z++) {
        if (Math.abs(x - 1) <= 1 || Math.abs(z - 1) <= 1) {
          pushUnique(blocks, x, 8, z, 'stone');
        }
      }
    }
    pushUnique(blocks, 1, 9, 1, 'crystal');
    pushUnique(blocks, 1, 10, 1, 'crystal');
    return Array.from(blocks.values());
  }

  if (key === 'glass_pavilion') {
    // 7x4x7 modern glass & crystal observatory
    for (let x = 0; x < 7; x++) {
      for (let z = 0; z < 7; z++) {
        pushUnique(blocks, x, 0, z, (x + z) % 2 === 0 ? 'stone' : 'wood');
      }
    }
    const corners = [
      [0, 0],
      [6, 0],
      [0, 6],
      [6, 6],
    ];
    for (const [cx, cz] of corners) {
      for (let y = 1; y <= 3; y++) {
        pushUnique(blocks, cx, y, cz, 'wood');
      }
    }
    for (let y = 1; y <= 3; y++) {
      for (let x = 1; x <= 5; x++) {
        if (!(x === 3 && y <= 2)) {
          pushUnique(blocks, x, y, 0, 'glass');
        }
        pushUnique(blocks, x, y, 6, 'glass');
      }
      for (let z = 1; z <= 5; z++) {
        pushUnique(blocks, 0, y, z, 'glass');
        pushUnique(blocks, 6, y, z, 'glass');
      }
    }
    for (let x = 0; x < 7; x++) {
      for (let z = 0; z < 7; z++) {
        pushUnique(blocks, x, 4, z, x >= 2 && x <= 4 && z >= 2 && z <= 4 ? 'crystal' : 'glass');
      }
    }
    return Array.from(blocks.values());
  }

  if (key === 'crystal_monument') {
    // 5x8x5 stepped obelisk with glowing crystal core
    for (let x = 0; x < 5; x++) {
      for (let z = 0; z < 5; z++) {
        pushUnique(blocks, x, 0, z, 'stone');
      }
    }
    for (let x = 1; x <= 3; x++) {
      for (let z = 1; z <= 3; z++) {
        pushUnique(blocks, x, 1, z, 'stone');
      }
    }
    for (let y = 2; y <= 6; y++) {
      pushUnique(blocks, 2, y, 2, 'crystal');
      if (y <= 4) {
        pushUnique(blocks, 1, y, 2, 'glass');
        pushUnique(blocks, 3, y, 2, 'glass');
        pushUnique(blocks, 2, y, 1, 'glass');
        pushUnique(blocks, 2, y, 3, 'glass');
      }
    }
    pushUnique(blocks, 2, 7, 2, 'crystal');
    return Array.from(blocks.values());
  }

  if (key === 'arch_bridge') {
    // 9-block span arched wood & stone bridge
    for (let x = 0; x < 9; x++) {
      const archY = Math.round(Math.sin((x / 8) * Math.PI) * 2);
      for (let z = 0; z < 3; z++) {
        pushUnique(blocks, x, archY, z, z === 1 ? 'wood' : 'stone');
      }
      if (x === 0 || x === 4 || x === 8) {
        pushUnique(blocks, x, archY + 1, 0, 'crystal');
        pushUnique(blocks, x, archY + 1, 2, 'crystal');
      }
    }
    return Array.from(blocks.values());
  }

  return null;
}
