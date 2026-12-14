import { create } from 'zustand';
import {
  AgentState,
  BLOCK_TYPE_TO_ID,
  BlockDelta,
  CameraMode,
  CHUNK_SIZE,
  ChatMessage,
  DiaryEntry,
  ID_TO_BLOCK_TYPE,
  SerializedChunk,
  ThoughtLogEntry,
  Vec3,
  WORLD_HEIGHT,
  WorldProp,
} from '../types/world';

interface ChunkEntry {
  cx: number;
  cz: number;
  data: Uint8Array;
  version: number;
}

interface WorldStoreState {
  connected: boolean;
  hasApiKey: boolean;
  requiresApiKey: boolean;
  chunks: Map<string, ChunkEntry>;
  chunkListVersion: number;
  props: WorldProp[];
  agent: AgentState;
  agentPath: Vec3[];
  thoughts: ThoughtLogEntry[];
  chat: ChatMessage[];
  diary: DiaryEntry[];
  cameraMode: CameraMode;
  isPointerLocked: boolean;
  thoughtPanelOpen: boolean;
  apiKeyModalOpen: boolean;

  setConnected: (connected: boolean) => void;
  setHasApiKey: (hasApiKey: boolean) => void;
  initWorld: (payload: {
    chunks: SerializedChunk[];
    props: WorldProp[];
    agent: AgentState;
    thoughts: ThoughtLogEntry[];
    chat: ChatMessage[];
    diary: DiaryEntry[];
    hasApiKey: boolean;
    requiresApiKey?: boolean;
  }) => void;
  applyBlockDeltas: (deltas: BlockDelta[]) => void;
  setProps: (props: WorldProp[]) => void;
  setAgentState: (agent: AgentState) => void;
  setAgentPath: (path: Vec3[]) => void;
  addThought: (entry: ThoughtLogEntry) => void;
  addChat: (msg: ChatMessage) => void;
  addDiary: (entry: DiaryEntry) => void;
  setCameraMode: (mode: CameraMode) => void;
  setPointerLocked: (locked: boolean) => void;
  setThoughtPanelOpen: (open: boolean) => void;
  setApiKeyModalOpen: (open: boolean) => void;
  getBlockIdAt: (x: number, y: number, z: number) => number;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export const useWorldStore = create<WorldStoreState>((set, get) => ({
  connected: false,
  hasApiKey: false,
  requiresApiKey: false,
  chunks: new Map(),
  chunkListVersion: 0,
  props: [],
  agent: {
    name: 'PINO',
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    position: { x: 0, y: 15, z: 0 },
    rotationY: 0,
    activity: 'idle',
    mood: 'curious',
    hobby: 'exploring town',
    currentThought: 'The town is quiet. I wonder what I will find today.',
    currentAction: 'Waiting for cloud Gemini configuration',
    isPaused: true,
    tickRateMs: 15000,
    blocksPlaced: 0,
    blocksBroken: 0,
    searchesPerformed: 0,
    propsFound: 0,
  },
  agentPath: [],
  thoughts: [],
  chat: [],
  diary: [],
  cameraMode: 'follow',
  isPointerLocked: false,
  thoughtPanelOpen: true,
  apiKeyModalOpen: false,

  setConnected: (connected) => set({ connected }),
  setHasApiKey: (hasApiKey) => set({ hasApiKey }),

  initWorld: (payload) => {
    const newChunks = new Map<string, ChunkEntry>();
    for (const c of payload.chunks) {
      newChunks.set(chunkKey(c.cx, c.cz), {
        cx: c.cx,
        cz: c.cz,
        data: new Uint8Array(c.blocks),
        version: 1,
      });
    }
    set({
      chunks: newChunks,
      chunkListVersion: get().chunkListVersion + 1,
      props: payload.props ?? [],
      agent: payload.agent,
      thoughts: payload.thoughts,
      chat: payload.chat,
      diary: payload.diary ?? [],
      hasApiKey: payload.hasApiKey,
      requiresApiKey: payload.requiresApiKey ?? !payload.hasApiKey,
      apiKeyModalOpen: payload.requiresApiKey ?? !payload.hasApiKey,
    });
  },

  applyBlockDeltas: (deltas) => {
    if (!deltas || deltas.length === 0) return;
    const chunks = get().chunks;
    const touchedKeys = new Set<string>();

    for (const d of deltas) {
      const ix = Math.floor(d.x);
      const iy = Math.floor(d.y);
      const iz = Math.floor(d.z);
      if (iy < 0 || iy >= WORLD_HEIGHT) continue;

      const cx = Math.floor(ix / CHUNK_SIZE);
      const cz = Math.floor(iz / CHUNK_SIZE);
      const lx = ((ix % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const lz = ((iz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;

      const key = chunkKey(cx, cz);
      let entry = chunks.get(key);
      if (!entry) {
        entry = {
          cx,
          cz,
          data: new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE),
          version: 0,
        };
        chunks.set(key, entry);
      }

      const idx = lx + lz * CHUNK_SIZE + iy * CHUNK_SIZE * CHUNK_SIZE;
      entry.data[idx] = BLOCK_TYPE_TO_ID[d.block_type] ?? 0;
      touchedKeys.add(key);

      // Mark neighbor chunks dirty if block lies on a chunk edge (for face culling)
      if (lx === 0) touchedKeys.add(chunkKey(cx - 1, cz));
      if (lx === CHUNK_SIZE - 1) touchedKeys.add(chunkKey(cx + 1, cz));
      if (lz === 0) touchedKeys.add(chunkKey(cx, cz - 1));
      if (lz === CHUNK_SIZE - 1) touchedKeys.add(chunkKey(cx, cz + 1));
    }

    for (const k of touchedKeys) {
      const e = chunks.get(k);
      if (e) e.version += 1;
    }

    set({ chunkListVersion: get().chunkListVersion + 1 });
  },

  setProps: (props) => set({ props }),
  setAgentState: (agent) => set({ agent }),
  setAgentPath: (agentPath) => set({ agentPath }),
  addThought: (entry) =>
    set((s) => ({ thoughts: [...s.thoughts.slice(-119), entry] })),
  addChat: (msg) =>
    set((s) => ({ chat: [...s.chat.slice(-119), msg] })),
  addDiary: (entry) =>
    set((s) => ({ diary: [...s.diary.slice(-59), entry] })),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setPointerLocked: (isPointerLocked) => set({ isPointerLocked }),
  setThoughtPanelOpen: (thoughtPanelOpen) => set({ thoughtPanelOpen }),
  setApiKeyModalOpen: (apiKeyModalOpen) => set({ apiKeyModalOpen }),

  getBlockIdAt: (x, y, z) => {
    if (y < 0 || y >= WORLD_HEIGHT) return 0;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const entry = get().chunks.get(chunkKey(cx, cz));
    if (!entry) return 0;
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const idx = lx + lz * CHUNK_SIZE + y * CHUNK_SIZE * CHUNK_SIZE;
    return entry.data[idx] ?? 0;
  },
}));

export { ID_TO_BLOCK_TYPE };
