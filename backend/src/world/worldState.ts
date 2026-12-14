import { fbm2D, deterministicRandom } from './noise.js';
import {
  BLOCK_TYPE_TO_ID,
  BlockDelta,
  BlockType,
  CHUNK_SIZE,
  ID_TO_BLOCK_TYPE,
  RelativeBlock,
  SOLID_BLOCK_TYPES,
  SerializedChunk,
  Vec3,
  WATER_LEVEL,
  WORLD_HEIGHT,
  WORLD_MAX_X,
  WORLD_MAX_Z,
  WORLD_MIN_X,
  WORLD_MIN_Z,
  WorldProp,
} from './types.js';
import { BUILTIN_BLUEPRINTS, getBlueprintBlocks } from './blueprints.js';

export class VoxelWorld {
  private chunks = new Map<string, Uint8Array>();
  private changedBlocks = new Map<string, BlockDelta>();
  private trackChanges = false;
  public props: WorldProp[] = [];

  constructor(private seed = 2026) {
    this.generateInitialWorld();
    this.trackChanges = true;
  }

  private chunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public isInBounds(x: number, y: number, z: number): boolean {
    return (
      x >= WORLD_MIN_X &&
      x <= WORLD_MAX_X &&
      z >= WORLD_MIN_Z &&
      z <= WORLD_MAX_Z &&
      y >= 0 &&
      y < WORLD_HEIGHT
    );
  }

  private getChunkCoords(x: number, z: number): { cx: number; cz: number; lx: number; lz: number } {
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return { cx, cz, lx, lz };
  }

  private index(lx: number, y: number, lz: number): number {
    return lx + lz * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE;
  }

  private getOrCreateChunk(cx: number, cz: number): Uint8Array {
    const key = this.chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
      this.chunks.set(key, chunk);
    }
    return chunk;
  }

  public getBlock(x: number, y: number, z: number): BlockType {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.isInBounds(ix, iy, iz)) return 'air';
    const { cx, cz, lx, lz } = this.getChunkCoords(ix, iz);
    const chunk = this.chunks.get(this.chunkKey(cx, cz));
    if (!chunk) return 'air';
    const id = chunk[this.index(lx, iy, lz)];
    return ID_TO_BLOCK_TYPE[id] ?? 'air';
  }

  public setBlock(x: number, y: number, z: number, blockType: BlockType): BlockDelta | null {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    if (!this.isInBounds(ix, iy, iz)) return null;
    if (!(blockType in BLOCK_TYPE_TO_ID)) return null;
    const { cx, cz, lx, lz } = this.getChunkCoords(ix, iz);
    const chunk = this.getOrCreateChunk(cx, cz);
    chunk[this.index(lx, iy, lz)] = BLOCK_TYPE_TO_ID[blockType];
    const delta = { x: ix, y: iy, z: iz, block_type: blockType };
    if (this.trackChanges) this.changedBlocks.set(`${ix},${iy},${iz}`, delta);
    return delta;
  }

  private generateInitialWorld(): void {
    // 1. Base terrain pass
    for (let x = WORLD_MIN_X; x <= WORLD_MAX_X; x++) {
      for (let z = WORLD_MIN_Z; z <= WORLD_MAX_Z; z++) {
        const n1 = fbm2D(x * 0.032, z * 0.032, this.seed, 4);
        const ridge = fbm2D(x * 0.075, z * 0.075, this.seed + 500, 3);
        const distCenter = Math.hypot(x, z);
        // Keep central plaza area gently sloped for building
        const plazaFlatten = Math.max(0, 1 - distCenter / 14);
        const rawHeight = 13 + n1 * 7 + ridge * 2.5;
        const height = Math.max(4, Math.min(WORLD_HEIGHT - 12, Math.round(rawHeight * (1 - plazaFlatten * 0.45) + 13 * plazaFlatten * 0.45)));

        for (let y = 0; y <= height; y++) {
          if (y === 0) {
            this.setBlock(x, y, z, 'stone');
          } else if (y < height - 3) {
            this.setBlock(x, y, z, 'stone');
          } else if (y < height) {
            this.setBlock(x, y, z, height > 18 ? 'stone' : 'dirt');
          } else {
            if (height < WATER_LEVEL) {
              this.setBlock(x, y, z, 'dirt');
            } else if (height >= 19) {
              this.setBlock(x, y, z, 'stone');
            } else {
              this.setBlock(x, y, z, 'grass');
            }
          }
        }

        // Fill water basins
        if (height < WATER_LEVEL) {
          for (let y = height + 1; y <= WATER_LEVEL; y++) {
            this.setBlock(x, y, z, 'water');
          }
        }
      }
    }

    // 2. Trees & glowing crystal spires (avoiding immediate spawn area (0..4, 0..4))
    for (let x = WORLD_MIN_X + 3; x <= WORLD_MAX_X - 3; x++) {
      for (let z = WORLD_MIN_Z + 3; z <= WORLD_MAX_Z - 3; z++) {
        if (Math.hypot(x, z) < 7) continue;
        const topY = this.getSurfaceY(x, z);
        const topBlock = this.getBlock(x, topY, z);
        if (topBlock !== 'grass' && topBlock !== 'stone') continue;

        const r = deterministicRandom(x, z, this.seed + 999);
        if (topBlock === 'grass' && r > 0.986) {
          this.placeTree(x, topY + 1, z);
        } else if (r < 0.0045) {
          // Small natural crystal cluster
          this.setBlock(x, topY + 1, z, 'crystal');
          if (deterministicRandom(x + 1, z, this.seed) > 0.45) {
            this.setBlock(x, topY + 2, z, 'crystal');
          }
        }
      }
    }

    // 3. Build Pino's cozy town & Art Studio near the central meadow
    this.buildPinosTown();
  }

  private buildPinosTown(): void {
    // Flatten a cozy village plaza in [-14..14] x [-12..10] at y=13
    for (let x = -14; x <= 14; x++) {
      for (let z = -12; z <= 10; z++) {
        if (Math.hypot(x, z) > 15) continue;
        for (let y = 14; y < WORLD_HEIGHT - 1; y++) {
          this.setBlock(x, y, z, 'air');
        }
        this.setBlock(x, 12, z, 'dirt');
        // Tiled cobalt sidewalk across the central town square & alley!
        const inTownSquare = x >= -11 && x <= 11 && z >= -9 && z <= 5;
        this.setBlock(x, 13, z, inTownSquare ? 'stone' : 'grass');
      }
    }

    // Tall twilight brick alleyway building on the left (Art Studio & Alley Wall)
    for (let dy = 1; dy <= 7; dy++) {
      for (let dz = -8; dz <= 0; dz++) {
        const isWindow = (dy === 3 || dy === 6) && (dz === -6 || dz === -3);
        this.setBlock(-11, 13 + dy, dz, isWindow ? 'glass' : 'wood');
      }
      for (let dx = -11; dx <= -5; dx++) {
        const isCanvas = dy <= 3 && dx >= -9 && dx <= -6;
        this.setBlock(dx, 13 + dy, -8, isCanvas ? 'stone' : 'wood');
      }
    }
    // Brick building roof ledge
    for (let dx = -11; dx <= -5; dx++) {
      for (let dz = -8; dz <= -5; dz++) {
        this.setBlock(dx, 20, dz, 'wood');
      }
    }

    // Second brick townhouse across the street (right side)
    for (let dy = 1; dy <= 6; dy++) {
      for (let dx = 6; dx <= 11; dx++) {
        for (let dz = -8; dz <= -4; dz++) {
          const isEdge = dx === 6 || dx === 11 || dz === -8 || dz === -4;
          if (!isEdge && dy < 6) continue;
          if (dz === -4 && dx === 8 && dy <= 2) continue; // doorway
          const isWin = dy === 4 && (dx === 7 || dx === 10 || dz === -6);
          this.setBlock(dx, 13 + dy, dz, isWin ? 'glass' : 'wood');
        }
      }
    }
    this.setBlock(8, 15, -6, 'crystal');

    // Sakura cherry-blossom trees framing the street
    this.placeTree(-4, 14, -7);
    this.placeTree(5, 14, 4);
    this.placeTree(-7, 14, 5);

    // Street crystal lantern posts
    this.setBlock(-4, 14, 1, 'wood');
    this.setBlock(-4, 15, 1, 'crystal');
    this.setBlock(4, 14, -2, 'wood');
    this.setBlock(4, 15, -2, 'crystal');

    // Hide 4 discoverable spray cans / paint buckets — with two tucked right by the alley dumpsters!
    const propSpots: Array<{
      id: string;
      kind: 'spray_can' | 'paint_bucket';
      label: string;
      color: string;
      x: number;
      z: number;
    }> = [
      { id: 'spray-crimson', kind: 'spray_can', label: 'Crimson Spray Can', color: '#f43f5e', x: -8, z: -3 },
      { id: 'spray-cyan', kind: 'spray_can', label: 'Electric Cyan Spray Can', color: '#22d3ee', x: -10, z: -1 },
      { id: 'spray-gold', kind: 'spray_can', label: 'Golden Ochre Spray Can', color: '#fbbf24', x: 10, z: -3 },
      { id: 'bucket-violet', kind: 'paint_bucket', label: 'Amethyst Paint Bucket', color: '#e879f9', x: -5, z: 6 },
    ];

    this.props = propSpots.map((p) => ({
      id: p.id,
      kind: p.kind,
      label: p.label,
      color: p.color,
      position: { x: p.x, y: this.getGroundStandableY(p.x, p.z), z: p.z },
      found: false,
    }));
  }

  public collectNearbyProps(pos: Vec3): WorldProp[] {
    const collected: WorldProp[] = [];
    for (const prop of this.props) {
      if (prop.found) continue;
      const dist = Math.hypot(pos.x - prop.position.x, pos.z - prop.position.z);
      if (dist <= 2.3 && Math.abs(pos.y - prop.position.y) <= 3) {
        prop.found = true;
        collected.push({ ...prop });
      }
    }
    return collected;
  }

  private placeTree(x: number, baseY: number, z: number): void {
    const trunkHeight = 3 + Math.floor(deterministicRandom(x, z, 77) * 2);
    for (let dy = 0; dy < trunkHeight; dy++) {
      this.setBlock(x, baseY + dy, z, 'wood');
    }
    const canopyY = baseY + trunkHeight;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dy = -1; dy <= 1; dy++) {
          const dist = Math.abs(dx) + Math.abs(dz) + Math.abs(dy);
          if (dist <= 3 && !(dx === 0 && dz === 0 && dy < 0)) {
            if (this.getBlock(x + dx, canopyY + dy, z + dz) === 'air') {
              this.setBlock(x + dx, canopyY + dy, z + dz, 'leaves');
            }
          }
        }
      }
    }
  }

  public getSurfaceY(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const b = this.getBlock(ix, y, iz);
      if (b !== 'air') {
        return y;
      }
    }
    return 0;
  }

  public getStandableY(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    for (let y = WORLD_HEIGHT - 3; y >= 1; y--) {
      const below = this.getBlock(ix, y - 1, iz);
      const body = this.getBlock(ix, y, iz);
      const head = this.getBlock(ix, y + 1, iz);
      if (SOLID_BLOCK_TYPES.has(below) && !SOLID_BLOCK_TYPES.has(body) && !SOLID_BLOCK_TYPES.has(head)) {
        return y;
      }
    }
    return this.getSurfaceY(ix, iz) + 1;
  }

  public getGroundStandableY(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    for (let y = 1; y < WORLD_HEIGHT - 2; y++) {
      if (this.isStandable(ix, y, iz)) return y;
    }
    return this.getStandableY(ix, iz);
  }

  public isStandable(x: number, y: number, z: number): boolean {
    if (!this.isInBounds(x, y, z) || !this.isInBounds(x, y + 1, z) || y < 1) return false;
    const below = this.getBlock(x, y - 1, z);
    const at = this.getBlock(x, y, z);
    const above = this.getBlock(x, y + 1, z);
    return SOLID_BLOCK_TYPES.has(below) && at === 'air' && above === 'air';
  }

  public serializeChunks(): SerializedChunk[] {
    const result: SerializedChunk[] = [];
    for (const [key, data] of this.chunks.entries()) {
      const [cxStr, czStr] = key.split(',');
      result.push({
        cx: Number(cxStr),
        cz: Number(czStr),
        blocks: Array.from(data),
      });
    }
    return result;
  }

  public serializeEdits(): BlockDelta[] {
    return [...this.changedBlocks.values()];
  }

  public restoreEdits(edits: BlockDelta[]): void {
    for (const edit of edits) {
      this.setBlock(edit.x, edit.y, edit.z, edit.block_type);
    }
  }

  public applyBlueprint(
    blueprintName: string,
    startX: number,
    startY: number,
    startZ: number,
    customBlocks?: RelativeBlock[]
  ): { deltas: BlockDelta[]; usedBlueprint: string } | { error: string } {
    const sx = Math.round(startX);
    const sy = Math.round(startY);
    const sz = Math.round(startZ);

    let pattern: RelativeBlock[] | null = null;
    if (customBlocks && customBlocks.length > 0) {
      pattern = customBlocks;
    } else {
      pattern = getBlueprintBlocks(blueprintName);
    }

    if (!pattern) {
      return {
        error: `Unknown blueprint '${blueprintName}'. Available built-in blueprints: ${BUILTIN_BLUEPRINTS.join(', ')}. Or provide custom 'blocks' array [{dx, dy, dz, block_type}].`,
      };
    }

    const deltas: BlockDelta[] = [];
    const maxBlocks = 1500;
    for (const item of pattern.slice(0, maxBlocks)) {
      const delta = this.setBlock(
        sx + Math.round(item.dx),
        sy + Math.round(item.dy),
        sz + Math.round(item.dz),
        item.block_type
      );
      if (delta) {
        deltas.push(delta);
      }
    }

    return { deltas, usedBlueprint: blueprintName };
  }

  public getSurroundings(cx: number, cy: number, cz: number, radius = 6) {
    const r = Math.max(2, Math.min(12, Math.round(radius)));
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    const iz = Math.round(cz);

    const blockCounts: Record<string, number> = {};
    const notableBlocks: Array<{ x: number; y: number; z: number; type: BlockType }> = [];
    const surfaceGrid: Array<{ x: number; z: number; surfaceY: number; topBlock: BlockType }> = [];

    for (let x = ix - r; x <= ix + r; x++) {
      for (let z = iz - r; z <= iz + r; z++) {
        if (!this.isInBounds(x, 0, z)) continue;
        const sy = this.getSurfaceY(x, z);
        const tb = this.getBlock(x, sy, z);
        if ((x - ix) % 2 === 0 && (z - iz) % 2 === 0) {
          surfaceGrid.push({ x, z, surfaceY: sy, topBlock: tb });
        }
        for (let y = Math.max(0, iy - r); y <= Math.min(WORLD_HEIGHT - 1, iy + r); y++) {
          const b = this.getBlock(x, y, z);
          if (b === 'air') continue;
          blockCounts[b] = (blockCounts[b] ?? 0) + 1;
          if (
            (b === 'crystal' || b === 'glass' || b === 'wood' || b === 'water') &&
            notableBlocks.length < 40
          ) {
            notableBlocks.push({ x, y, z, type: b });
          }
        }
      }
    }

    const nearbyUnfoundProps = this.props
      .filter((p) => !p.found)
      .map((p) => ({
        id: p.id,
        kind: p.kind,
        label: p.label,
        x: p.position.x,
        y: p.position.y,
        z: p.position.z,
        distance: Number(Math.hypot(p.position.x - ix, p.position.z - iz).toFixed(1)),
      }))
      .sort((a, b) => a.distance - b.distance);

    return {
      agentPosition: { x: ix, y: iy, z: iz },
      radius: r,
      worldBounds: {
        minX: WORLD_MIN_X,
        maxX: WORLD_MAX_X,
        minZ: WORLD_MIN_Z,
        maxZ: WORLD_MAX_Z,
        maxY: WORLD_HEIGHT - 1,
      },
      townLandmarks: {
        artStudio: { x: -8, y: 14, z: -5, note: 'Open-air Art Studio with stone canvas wall at z=-7' },
        cottage: { x: 7, y: 14, z: -6, note: 'Cozy wooden & stone cottage' },
        plazaLantern: { x: 3, y: 14, z: 3 },
      },
      hiddenPropsNearby: nearbyUnfoundProps,
      blockCounts,
      notableBlocks,
      sampledSurfaceGrid: surfaceGrid.slice(0, 64),
      availableBlueprints: BUILTIN_BLUEPRINTS,
    };
  }

  /**
   * 3D A* pathfinder over walkable voxel terrain.
   * Allows step-up by 1 block and step-down by up to 2 blocks.
   */
  public findPath(start: Vec3, rawGoal: Vec3): Vec3[] {
    const sx = Math.round(start.x);
    const sy = Math.round(start.y);
    const sz = Math.round(start.z);

    let gx = Math.max(WORLD_MIN_X, Math.min(WORLD_MAX_X, Math.round(rawGoal.x)));
    let gz = Math.max(WORLD_MIN_Z, Math.min(WORLD_MAX_Z, Math.round(rawGoal.z)));
    let gy = Math.round(rawGoal.y);

    if (!this.isStandable(gx, gy, gz)) {
      gy = this.getStandableY(gx, gz);
    }

    const startKey = `${sx},${sy},${sz}`;
    const goalKey = `${gx},${gy},${gz}`;
    if (startKey === goalKey) return [{ x: sx, y: sy, z: sz }];

    interface Node {
      x: number;
      y: number;
      z: number;
      g: number;
      f: number;
    }

    const open: Node[] = [{ x: sx, y: sy, z: sz, g: 0, f: Math.abs(gx - sx) + Math.abs(gy - sy) + Math.abs(gz - sz) }];
    const cameFrom = new Map<string, string>();
    const gScore = new Map<string, number>([[startKey, 0]]);
    const closed = new Set<string>();
    const coords = new Map<string, Vec3>([[startKey, { x: sx, y: sy, z: sz }]]);

    let bestClosestKey = startKey;
    let bestClosestDist = Infinity;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let iterations = 0;
    const maxIterations = 3500;

    while (open.length > 0 && iterations < maxIterations) {
      iterations++;
      // Pop lowest f
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const current = open.splice(bestIdx, 1)[0];
      const cKey = `${current.x},${current.y},${current.z}`;
      if (closed.has(cKey)) continue;
      closed.add(cKey);

      const distToGoal = Math.hypot(current.x - gx, current.y - gy, current.z - gz);
      if (distToGoal < bestClosestDist) {
        bestClosestDist = distToGoal;
        bestClosestKey = cKey;
      }

      if (cKey === goalKey || distToGoal <= 1.2) {
        return this.reconstructPath(cameFrom, coords, cKey);
      }

      for (const [dx, dz] of dirs) {
        const nx = current.x + dx;
        const nz = current.z + dz;
        for (const dy of [0, 1, -1, -2]) {
          const ny = current.y + dy;
          if (!this.isStandable(nx, ny, nz)) continue;
          // Ensure headroom when jumping up
          if (dy === 1 && this.getBlock(current.x, current.y + 2, current.z) !== 'air') continue;

          const nKey = `${nx},${ny},${nz}`;
          if (closed.has(nKey)) continue;
          const tentativeG = current.g + 1 + Math.abs(dy) * 0.25;
          if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
            cameFrom.set(nKey, cKey);
            gScore.set(nKey, tentativeG);
            coords.set(nKey, { x: nx, y: ny, z: nz });
            const h = Math.abs(gx - nx) + Math.abs(gy - ny) + Math.abs(gz - nz);
            open.push({ x: nx, y: ny, z: nz, g: tentativeG, f: tentativeG + h });
          }
          break; // Take highest standable y in column step
        }
      }
    }

    return this.reconstructPath(cameFrom, coords, bestClosestKey);
  }

  private reconstructPath(
    cameFrom: Map<string, string>,
    coords: Map<string, Vec3>,
    endKey: string
  ): Vec3[] {
    const path: Vec3[] = [];
    let curr: string | undefined = endKey;
    while (curr) {
      const p = coords.get(curr);
      if (p) path.push(p);
      curr = cameFrom.get(curr);
    }
    return path.reverse();
  }
}
