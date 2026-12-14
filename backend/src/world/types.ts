export type BlockType =
  | 'air'
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'wood'
  | 'leaves'
  | 'glass'
  | 'water'
  | 'crystal';

export const BLOCK_TYPE_TO_ID: Record<BlockType, number> = {
  air: 0,
  grass: 1,
  dirt: 2,
  stone: 3,
  wood: 4,
  leaves: 5,
  glass: 6,
  water: 7,
  crystal: 8,
};

export const ID_TO_BLOCK_TYPE: BlockType[] = [
  'air',
  'grass',
  'dirt',
  'stone',
  'wood',
  'leaves',
  'glass',
  'water',
  'crystal',
];

export const SOLID_BLOCK_TYPES = new Set<BlockType>([
  'grass',
  'dirt',
  'stone',
  'wood',
  'leaves',
  'glass',
  'crystal',
]);

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 48;
export const WORLD_MIN_X = -32;
export const WORLD_MAX_X = 31;
export const WORLD_MIN_Z = -32;
export const WORLD_MAX_Z = 31;
export const WATER_LEVEL = 11;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface BlockDelta {
  x: number;
  y: number;
  z: number;
  block_type: BlockType;
}

export interface RelativeBlock {
  dx: number;
  dy: number;
  dz: number;
  block_type: BlockType;
}

export type AgentActivity =
  | 'idle'
  | 'thinking'
  | 'moving'
  | 'building'
  | 'searching'
  | 'computing';

export type AgentMood =
  | 'curious'
  | 'creative'
  | 'cozy'
  | 'mischievous'
  | 'inspired'
  | 'focused';

export type AgentProvider = 'gemini';

export interface WorldProp {
  id: string;
  kind: 'spray_can' | 'paint_bucket';
  label: string;
  color: string;
  position: Vec3;
  found: boolean;
}

export interface DiaryEntry {
  id: string;
  timestamp: number;
  mood: AgentMood;
  entry: string;
}

export interface AgentState {
  name: string;
  provider: AgentProvider;
  model: string;
  position: Vec3;
  rotationY: number;
  activity: AgentActivity;
  mood: AgentMood;
  hobby: string;
  currentThought: string;
  currentAction: string;
  isPaused: boolean;
  tickRateMs: number;
  blocksPlaced: number;
  blocksBroken: number;
  searchesPerformed: number;
  propsFound: number;
}

export type ThoughtEventType =
  | 'thought'
  | 'tool_call'
  | 'tool_result'
  | 'web_search'
  | 'code_exec'
  | 'error'
  | 'system';

export interface ThoughtLogEntry {
  id: string;
  timestamp: number;
  type: ThoughtEventType;
  title: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  timestamp: number;
  sender: 'user' | 'ai' | 'system';
  text: string;
}

export interface SerializedChunk {
  cx: number;
  cz: number;
  blocks: number[];
}
