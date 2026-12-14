import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { rm } from 'node:fs/promises';
import { AutonomousAgent, normalizeGeminiContents } from './agent/autonomousLoop.js';
import { WorldPersistence } from './world/persistence.js';
import { VoxelWorld } from './world/worldState.js';
import { runSandboxedCode } from './tools/sandbox.js';
import { executeAgentTool } from './tools/toolRegistry.js';
import { AgentState } from './world/types.js';

async function runTests() {
  console.log('--- 1. Testing VoxelWorld Terrain & Perception ---');
  const world = new VoxelWorld(2026);
  const chunks = world.serializeChunks();
  assert.equal(chunks.length, 16, 'Expected 4x4 = 16 chunks');

  const startY = world.getStandableY(0, 0);
  assert.ok(startY > 1 && startY < 40, `Expected valid standable Y at (0,0), got ${startY}`);
  assert.equal(world.isStandable(0, startY, 0), true, '(0, startY, 0) should be standable');

  const spawnY = world.getGroundStandableY(0, 0);
  const defaultSpawnAgent = new AutonomousAgent(world, { apiKey: '' });
  assert.equal(world.isStandable(0, spawnY, 0), true, 'Spawn cell should be standable');
  assert.deepEqual(
    defaultSpawnAgent.state.position,
    { x: 0, y: spawnY, z: 0 },
    'Pino should spawn on the central plaza surface'
  );
  const restoredUndergroundAgent = new AutonomousAgent(world, {
    apiKey: '',
    initialState: { position: { x: 0, y: 1, z: 0 } },
  });
  assert.deepEqual(
    restoredUndergroundAgent.state.position,
    { x: 0, y: spawnY, z: 0 },
    'An underground saved position should reset to the surface spawn'
  );

  const propWorld = new VoxelWorld(2026);
  const propStart = { x: 0, y: propWorld.getStandableY(0, 0), z: 0 };
  for (const prop of propWorld.props) {
    assert.equal(
      propWorld.isStandable(prop.position.x, prop.position.y, prop.position.z),
      true,
      `${prop.label} should be on a walkable surface`
    );
    const propPath = propWorld.findPath(propStart, prop.position);
    assert.ok(propPath.length > 0, `Expected a path to ${prop.label}`);
    propWorld.collectNearbyProps(propPath[propPath.length - 1]);
  }
  assert.ok(propWorld.props.every((prop) => prop.found), 'Expected reachable props to be collectable');

  const surroundings = world.getSurroundings(0, startY, 0, 6);
  assert.ok(Object.keys(surroundings.blockCounts).length >= 2, 'Expected multiple block types in surroundings');
  console.log('✓ Terrain & surroundings verified:', surroundings.blockCounts);

  console.log('--- 2. Testing 3D A* Pathfinding ---');
  const goalY = world.getStandableY(8, -6);
  const path = world.findPath({ x: 0, y: startY, z: 0 }, { x: 8, y: goalY, z: -6 });
  assert.ok(path.length >= 5, `Expected multi-step path, got ${path.length}`);
  const end = path[path.length - 1];
  assert.ok(Math.hypot(end.x - 8, end.z - -6) <= 2, 'Path should reach near target');
  console.log(`✓ Pathfinding found ${path.length}-step route to (${end.x}, ${end.y}, ${end.z})`);

  console.log('--- 3. Testing Sandboxed JS & Python Procedural Generation ---');
  const jsRes = await runSandboxedCode(
    `for (let i = 0; i < 6; i++) {
       emitBlock(Math.round(Math.cos(i) * 3), i, Math.round(Math.sin(i) * 3), i % 2 === 0 ? 'crystal' : 'glass');
     }
     console.log('Spiral computed');`,
    'javascript'
  );
  assert.equal(jsRes.error, undefined);
  assert.equal(jsRes.blocks.length, 6);
  console.log('✓ JS sandbox generated', jsRes.blocks.length, 'blocks');

  const pyRes = await runSandboxedCode(
    `for y in range(4):
    emit_block(0, y, 0, "crystal")
print("Tower ready")`,
    'python'
  );
  assert.equal(pyRes.error, undefined);
  assert.equal(pyRes.blocks.length, 4);
  console.log('✓ Python sandbox generated', pyRes.blocks.length, 'blocks');

  const pyBlocked = await runSandboxedCode('import os\nos.listdir("/")', 'python');
  assert.ok(pyBlocked.error, 'Unsafe Python import should be blocked');
  console.log('✓ Python sandbox security guard blocked unsafe import');

  console.log('--- 4. Testing Tool Execution & Structure Building ---');
  const agentState: AgentState = {
    name: 'PINO',
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    position: { x: 0, y: startY, z: 0 },
    rotationY: 0,
    activity: 'idle',
    mood: 'curious',
    hobby: 'exploring town',
    currentThought: '',
    currentAction: '',
    isPaused: false,
    tickRateMs: 8000,
    blocksPlaced: 0,
    blocksBroken: 0,
    searchesPerformed: 0,
    propsFound: 0,
  };
  let emittedDeltas = 0;
  const lastGeneratedBlocks = { blocks: jsRes.blocks };

  const buildRes = await executeAgentTool(
    'build_structure',
    {
      blueprint_name: 'procedural',
      start_x: 2,
      start_y: world.getSurfaceY(2, 2) + 1,
      start_z: 2,
    },
    {
      world,
      agentState,
      ai: null,
      model: 'gemini-3.8-flash',
      lastGeneratedBlocks,
      callbacks: {
        onBlocksUpdated: (deltas) => {
          emittedDeltas += deltas.length;
        },
        onPropsUpdated: () => {},
        onAgentMoved: async () => {},
        onAgentStateChange: () => {},
        onLogThought: () => {},
        onSpeakToUser: () => {},
        onWriteDiary: () => {},
      },
    }
  );
  assert.equal(buildRes.success, true);
  assert.equal(emittedDeltas, 6);
  assert.equal(world.props.length, 4, 'Expected 4 hidden props in Pino town');
  console.log('✓ Tool registry procedural build & Pino town props verified');

  console.log('--- 5. Testing cloud Gemini configuration and save/restore ---');
  const normalizedContents = normalizeGeminiContents([
    { role: 'user', parts: [{ text: 'visitor message' }] },
    { text: 'loose part' },
    { role: 'model', parts: [{ text: 'Pino reply' }] },
    { role: 'model' },
  ]);
  assert.deepEqual(
    normalizedContents,
    [
      { role: 'user', parts: [{ text: 'visitor message' }] },
      { role: 'user', parts: [{ text: 'loose part' }] },
      { role: 'model', parts: [{ text: 'Pino reply' }] },
    ],
    'Gemini history must group Parts inside role-tagged Content objects'
  );
  assert.ok(
    normalizedContents.every(
      (content) => (content.role === 'user' || content.role === 'model') && Array.isArray(content.parts)
    ),
    'Every Gemini history entry should be a role-tagged Content object'
  );

  const cloudAgent = new AutonomousAgent(new VoxelWorld(2026), { apiKey: '' });
  assert.equal(cloudAgent.state.provider, 'gemini');
  assert.equal(cloudAgent.state.isPaused, true, 'Cloud agent should wait until the server key exists');
  assert.equal(cloudAgent.hasApiKey(), false);
  assert.equal(cloudAgent.requiresApiKey(), true);
  cloudAgent.setTickRateMs(60_000);
  assert.equal(cloudAgent.state.tickRateMs, 15_000, 'Cloud cadence should stay within 5–15 seconds');
  cloudAgent.enqueueUserMessage('Write a little diary entry!');
  assert.equal(cloudAgent.chat.at(-1)?.sender, 'user', 'Visitor message should be recorded');
  const configuredAgent = new AutonomousAgent(new VoxelWorld(2026), {
    apiKey: 'server-key-placeholder',
    initialState: { isPaused: true },
  });
  assert.equal(configuredAgent.state.isPaused, false, 'A configured cloud agent should auto-resume');
  if (!process.env.DATABASE_URL) {
    const previousMode = process.env.PERSISTENCE_MODE;
    process.env.PERSISTENCE_MODE = 'neon';
    assert.throws(
      () => new WorldPersistence(),
      /DATABASE_URL is required/,
      'Hosted Neon mode must fail fast without its database URL'
    );
    if (previousMode === undefined) delete process.env.PERSISTENCE_MODE;
    else process.env.PERSISTENCE_MODE = previousMode;
  }
  console.log('✓ Cloud Gemini stays server-key-only and clamps its cadence');

  const persistencePath = join(tmpdir(), `pino-world-test-${process.pid}.json`);
  const persistenceWorld = new VoxelWorld(2026);
  persistenceWorld.setBlock(0, 25, 0, 'crystal');
  const persistence = new WorldPersistence(persistencePath);
  persistence.schedule({
    version: 1,
    savedAt: Date.now(),
    edits: persistenceWorld.serializeEdits(),
    props: persistenceWorld.props,
    agent: cloudAgent.state,
    thoughts: [],
    chat: [],
    diary: [],
  });
  await persistence.flush();
  const saved = await persistence.load();
  assert.ok(saved, 'Expected to read the saved local world snapshot');
  const restoredWorld = new VoxelWorld(2026);
  restoredWorld.restoreEdits(saved.edits);
  assert.equal(restoredWorld.getBlock(0, 25, 0), 'crystal');
  await rm(persistencePath, { force: true });
  console.log('✓ Development JSON world edits survive a save and reload');

  console.log('ALL BACKEND TESTS PASSED');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
