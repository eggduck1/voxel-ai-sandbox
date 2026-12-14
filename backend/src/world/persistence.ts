import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { z } from 'zod';
import {
  AgentState,
  BlockDelta,
  ChatMessage,
  DiaryEntry,
  ThoughtLogEntry,
  WorldProp,
} from './types.js';

const vec3Schema = z.object({ x: z.number(), y: z.number(), z: z.number() });
const moodSchema = z.enum([
  'curious',
  'creative',
  'cozy',
  'mischievous',
  'inspired',
  'focused',
]);
const snapshotSchema = z.object({
  version: z.literal(1),
  savedAt: z.number(),
  edits: z.array(
    z.object({
      x: z.number(),
      y: z.number(),
      z: z.number(),
      block_type: z.enum([
        'air',
        'grass',
        'dirt',
        'stone',
        'wood',
        'leaves',
        'glass',
        'water',
        'crystal',
      ]),
    })
  ),
  props: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(['spray_can', 'paint_bucket']),
      label: z.string(),
      color: z.string(),
      position: vec3Schema,
      found: z.boolean(),
    })
  ),
  agent: z.object({
    name: z.string(),
    provider: z.enum(['local', 'ollama', 'gemini']).transform(() => 'gemini'),
    model: z.string(),
    position: vec3Schema,
    rotationY: z.number(),
    activity: z.enum(['idle', 'thinking', 'moving', 'building', 'searching', 'computing']),
    mood: moodSchema,
    hobby: z.string(),
    currentThought: z.string(),
    currentAction: z.string(),
    isPaused: z.boolean(),
    tickRateMs: z.number(),
    blocksPlaced: z.number(),
    blocksBroken: z.number(),
    searchesPerformed: z.number(),
    propsFound: z.number(),
  }),
  thoughts: z.array(
    z.object({
      id: z.string(),
      timestamp: z.number(),
      type: z.enum([
        'thought',
        'tool_call',
        'tool_result',
        'web_search',
        'code_exec',
        'error',
        'system',
      ]),
      title: z.string(),
      content: z.string(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    })
  ),
  chat: z.array(
    z.object({
      id: z.string(),
      timestamp: z.number(),
      sender: z.enum(['user', 'ai', 'system']),
      text: z.string(),
    })
  ),
  diary: z.array(
    z.object({
      id: z.string(),
      timestamp: z.number(),
      mood: moodSchema,
      entry: z.string(),
    })
  ),
});

export interface WorldSnapshot {
  version: 1;
  savedAt: number;
  edits: BlockDelta[];
  props: WorldProp[];
  agent: AgentState;
  thoughts: ThoughtLogEntry[];
  chat: ChatMessage[];
  diary: DiaryEntry[];
}

const DEFAULT_SAVE_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../data/pino-world.json'
);

export class WorldPersistence {
  private timer: NodeJS.Timeout | null = null;
  private latest: WorldSnapshot | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  private readonly sql: NeonQueryFunction<false, false> | null;
  private tableReady: Promise<void> | null = null;
  private lastRemoteWriteAt = 0;
  private readonly remoteWriteIntervalMs = 10 * 60 * 1_000;
  public readonly mode: 'neon' | 'local-json';

  constructor(private readonly filePath = process.env.WORLD_SAVE_PATH || DEFAULT_SAVE_PATH) {
    const databaseUrl = process.env.DATABASE_URL;
    if (process.env.PERSISTENCE_MODE === 'neon' && !databaseUrl) {
      throw new Error('DATABASE_URL is required when PERSISTENCE_MODE=neon.');
    }
    this.sql = databaseUrl ? neon<false, false>(databaseUrl) : null;
    this.mode = this.sql ? 'neon' : 'local-json';
  }

  public async load(): Promise<WorldSnapshot | null> {
    if (this.sql) {
      await this.ensureRemoteTable();
      const rows = await this.sql`SELECT snapshot FROM pino_world_state WHERE id = 'main'`;
      if (!rows.length) return null;
      return snapshotSchema.parse(rows[0].snapshot) as WorldSnapshot;
    }

    let text: string;
    try {
      text = await readFile(this.filePath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    return snapshotSchema.parse(JSON.parse(text)) as WorldSnapshot;
  }

  public schedule(snapshot: WorldSnapshot): void {
    this.latest = structuredClone({ ...snapshot, savedAt: Date.now() });
    if (this.timer) return;
    const delay = this.sql
      ? Math.max(350, this.lastRemoteWriteAt + this.remoteWriteIntervalMs - Date.now())
      : 350;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush().catch((error: unknown) => {
        console.error(`[Persistence] Could not save ${this.mode} world:`, error);
      });
    }, delay);
  }

  public async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const snapshot = this.latest;
    if (!snapshot) return;
    this.latest = null;

    if (this.sql) this.lastRemoteWriteAt = Date.now();
    const write = this.writeQueue.catch(() => undefined).then(async () => {
      if (this.sql) {
        await this.ensureRemoteTable();
        await this.sql`
          INSERT INTO pino_world_state (id, snapshot, updated_at)
          VALUES ('main', ${JSON.stringify(snapshot)}::jsonb, now())
          ON CONFLICT (id)
          DO UPDATE SET snapshot = EXCLUDED.snapshot, updated_at = now()
        `;
        return;
      }
      await mkdir(dirname(this.filePath), { recursive: true });
      const temporaryPath = `${this.filePath}.tmp`;
      await writeFile(temporaryPath, JSON.stringify(snapshot), 'utf8');
      await rename(temporaryPath, this.filePath);
    });
    this.writeQueue = write;

    try {
      await write;
    } catch (error) {
      this.latest = snapshot;
      throw error;
    }
  }

  private ensureRemoteTable(): Promise<void> {
    if (!this.sql) return Promise.resolve();
    if (!this.tableReady) {
      this.tableReady = this.sql`
        CREATE TABLE IF NOT EXISTS pino_world_state (
          id TEXT PRIMARY KEY,
          snapshot JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
      `.then(() => undefined);
    }
    return this.tableReady;
  }
}
