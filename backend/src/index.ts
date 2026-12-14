import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { VoxelWorld } from './world/worldState.js';
import { WorldPersistence } from './world/persistence.js';
import { AutonomousAgent } from './agent/autonomousLoop.js';
import { BlockType } from './world/types.js';

const PORT = Number(process.env.PORT || 3001);
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const frontendDist = resolve(projectRoot, 'frontend/dist');
const frontendIndex = resolve(frontendDist, 'index.html');
const devOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const publicOrigin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const allowedOrigins = publicOrigin ? [publicOrigin] : devOrigins;

const app = express();
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '32kb' }));
app.use(express.static(frontendDist));

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
  },
});

async function startServer(): Promise<void> {
  const persistence = new WorldPersistence();
  const saved = await persistence.load();
  const world = new VoxelWorld(2026);
  if (saved) {
    world.restoreEdits(saved.edits);
    world.props = saved.props;
  }

  const agent = new AutonomousAgent(world, {
    apiKey: process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL,
    initialState: saved?.agent,
    logs: saved
      ? { thoughts: saved.thoughts, chat: saved.chat, diary: saved.diary }
      : undefined,
  });
  const scheduleSave = () => {
    const logs = agent.getHistoryLogs();
    persistence.schedule({
      version: 1,
      savedAt: Date.now(),
      edits: world.serializeEdits(),
      props: world.props,
      agent: agent.state,
      thoughts: logs.thoughts,
      chat: logs.chat,
      diary: logs.diary,
    });
  };

  agent.setCallbacks({
    onState: (state) => {
      io.emit('agent:state', state);
      scheduleSave();
    },
    onThought: (entry) => {
      io.emit('thought:log', entry);
      scheduleSave();
    },
    onChat: (message) => {
      io.emit('chat:message', message);
      scheduleSave();
    },
    onDiary: (entry) => {
      io.emit('diary:entry', entry);
      scheduleSave();
    },
    onBlocksUpdated: (deltas) => {
      io.emit('world:blocks_updated', deltas);
      scheduleSave();
    },
    onAgentPath: (path) => io.emit('agent:path', path),
    onPropsUpdated: (props) => {
      io.emit('world:props_updated', props);
      scheduleSave();
    },
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      provider: agent.state.provider,
      requiresApiKey: agent.requiresApiKey(),
      hasApiKey: agent.hasApiKey(),
      persistence: persistence.mode,
      agent: agent.state,
    });
  });

  app.get(/^\/(?!api(?:\/|$)|socket\.io(?:\/|$)).*/, (_req, res, next) => {
    res.sendFile(frontendIndex, (error) => {
      if (error) next(error);
    });
  });

  io.on('connection', (socket) => {
    const logs = agent.getHistoryLogs();
    socket.emit('world:init', {
      chunks: world.serializeChunks(),
      props: world.props,
      agent: agent.state,
      thoughts: logs.thoughts,
      chat: logs.chat,
      diary: logs.diary,
      hasApiKey: agent.hasApiKey(),
      requiresApiKey: agent.requiresApiKey(),
    });

    socket.on('user:chat', (payload: { message?: string }) => {
      if (typeof payload?.message === 'string' && payload.message.trim()) {
        agent.enqueueUserMessage(payload.message);
      }
    });

    socket.on(
      'world:user_set_block',
      (payload: { x: number; y: number; z: number; block_type: BlockType }) => {
        const delta = world.setBlock(payload.x, payload.y, payload.z, payload.block_type);
        if (delta) {
          io.emit('world:blocks_updated', [delta]);
          scheduleSave();
        }
      }
    );
  });

  scheduleSave();
  agent.start();
  httpServer.listen(PORT, () => {
    console.log(`[Pino World] Listening on port ${PORT}`);
    console.log(`[Pino World] AI provider: ${agent.state.provider}`);
    console.log(`[Pino World] Gemini API key configured: ${agent.hasApiKey()}`);
    console.log(`[Pino World] Persistence: ${persistence.mode}`);
  });

  const shutdown = () => {
    agent.stop();
    void persistence
      .flush()
      .catch((error: unknown) => console.error('[Pino World] Final save failed:', error))
      .finally(() => httpServer.close(() => process.exit(0)));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

void startServer().catch((error: unknown) => {
  console.error('[Pino World] Could not start:', error);
  process.exitCode = 1;
});
