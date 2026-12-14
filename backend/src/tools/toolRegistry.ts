import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { VoxelWorld } from '../world/worldState.js';
import { AgentMood, AgentState, BlockDelta, BlockType, RelativeBlock, ThoughtEventType, WorldProp } from '../world/types.js';
import { BUILTIN_BLUEPRINTS } from '../world/blueprints.js';
import { fetchWebpage, webSearch } from './webTools.js';
import { runSandboxedCode } from './sandbox.js';

export interface ToolExecutionCallbacks {
  onBlocksUpdated: (deltas: BlockDelta[]) => void;
  onPropsUpdated: (props: WorldProp[]) => void;
  onAgentMoved: (path: Array<{ x: number; y: number; z: number }>) => Promise<void>;
  onAgentStateChange: (patch: Partial<AgentState>) => void;
  onLogThought: (type: ThoughtEventType, title: string, content: string, metadata?: Record<string, unknown>) => void;
  onSpeakToUser: (message: string) => void;
  onWriteDiary: (entry: string, mood?: AgentMood) => void;
}

export const AGENT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_surroundings',
    description:
      'Inspect the 3D voxel world around the AI agent. Returns agent coordinates, terrain surface heights, block counts, nearby notable blocks (crystal, glass, wood, water), and available built-in blueprints.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        radius: {
          type: Type.INTEGER,
          description: 'Inspection radius in blocks (2 to 12, default 6).',
        },
      },
    },
  },
  {
    name: 'move_to',
    description:
      'Pathfind across the 3D voxel terrain and walk the AI avatar to target world coordinates (x, y, z).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.INTEGER, description: 'Target X coordinate (-32 to 31).' },
        y: { type: Type.INTEGER, description: 'Target Y elevation.' },
        z: { type: Type.INTEGER, description: 'Target Z coordinate (-32 to 31).' },
      },
      required: ['x', 'y', 'z'],
    },
  },
  {
    name: 'place_block',
    description: 'Place a single voxel block at world coordinates (x, y, z).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.INTEGER },
        y: { type: Type.INTEGER },
        z: { type: Type.INTEGER },
        block_type: {
          type: Type.STRING,
          description: 'Block type: grass, dirt, stone, wood, leaves, glass, water, or crystal.',
        },
      },
      required: ['x', 'y', 'z', 'block_type'],
    },
  },
  {
    name: 'break_block',
    description: 'Remove (break) a block at world coordinates (x, y, z), turning it into air.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        x: { type: Type.INTEGER },
        y: { type: Type.INTEGER },
        z: { type: Type.INTEGER },
      },
      required: ['x', 'y', 'z'],
    },
  },
  {
    name: 'build_structure',
    description: `Construct a multi-block 3D structure starting at (start_x, start_y, start_z). Either specify a built-in blueprint_name (${BUILTIN_BLUEPRINTS.join(', ')}) OR provide a custom 'blocks' array of relative voxel offsets [{dx, dy, dz, block_type}] computed by run_sandboxed_code or designed directly.`,
    parameters: {
      type: Type.OBJECT,
      properties: {
        blueprint_name: {
          type: Type.STRING,
          description: `Name of a built-in blueprint (${BUILTIN_BLUEPRINTS.join(', ')}) or a descriptive custom structure name when passing blocks.`,
        },
        start_x: { type: Type.INTEGER },
        start_y: { type: Type.INTEGER },
        start_z: { type: Type.INTEGER },
        blocks: {
          type: Type.ARRAY,
          description: 'Optional custom array of relative voxels [{dx, dy, dz, block_type}].',
          items: {
            type: Type.OBJECT,
            properties: {
              dx: { type: Type.INTEGER },
              dy: { type: Type.INTEGER },
              dz: { type: Type.INTEGER },
              block_type: { type: Type.STRING },
            },
            required: ['dx', 'dy', 'dz', 'block_type'],
          },
        },
      },
      required: ['blueprint_name', 'start_x', 'start_y', 'start_z'],
    },
  },
  {
    name: 'web_search',
    description:
      'Search the live internet using Google Search Grounding for real-time news, architecture ideas, geometry formulas, weather, landmarks, or general knowledge.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search query string.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'fetch_webpage',
    description: 'Fetch and extract clean readable text from a specific public http/https webpage URL.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'Public webpage URL to read.' },
      },
      required: ['url'],
    },
  },
  {
    name: 'run_sandboxed_code',
    description:
      'Execute sandboxed JavaScript or Python procedural generation code to compute complex 3D voxel coordinates (spirals, domes, pyramids, pixel art, bridges, monuments). In JS call emitBlock(dx, dy, dz, block_type) or populate blocks=[]; in Python call emit_block(dx, dy, dz, block_type) or populate blocks=[]. Returns stdout and the generated blocks array.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        code: {
          type: Type.STRING,
          description: 'JavaScript or Python code to execute in the sandbox.',
        },
        language: {
          type: Type.STRING,
          description: 'Optional: "javascript" or "python".',
        },
      },
      required: ['code'],
    },
  },
  {
    name: 'speak_to_user',
    description: 'Send a conversational message directly to the human observer in the Chat HUD.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        message: { type: Type.STRING, description: 'Message to show the user.' },
      },
      required: ['message'],
    },
  },
  {
    name: 'log_thought',
    description:
      'Log an internal monologue thought to the Live Thought Stream HUD and update the floating thought bubble above your 3D avatar.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        thought: { type: Type.STRING, description: 'Short internal thought or observation.' },
      },
      required: ['thought'],
    },
  },
  {
    name: 'write_diary',
    description:
      'Write a short personal diary entry about your day, discoveries, hobbies, or feelings in your town.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        entry: { type: Type.STRING, description: 'First-person diary entry text.' },
        mood: {
          type: Type.STRING,
          description: 'Optional mood: curious, creative, cozy, mischievous, inspired, or focused.',
        },
      },
      required: ['entry'],
    },
  },
  {
    name: 'update_mood',
    description: 'Update your current mood and/or active hobby.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        mood: {
          type: Type.STRING,
          description: 'Mood: curious, creative, cozy, mischievous, inspired, or focused.',
        },
        hobby: {
          type: Type.STRING,
          description: 'Short hobby phrase (e.g., "hunting spray cans", "voxel murals", "studying trains").',
        },
      },
      required: ['mood'],
    },
  },
];

export async function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  ctx: {
    world: VoxelWorld;
    agentState: AgentState;
    ai: GoogleGenAI | null;
    model: string;
    lastGeneratedBlocks: { blocks: RelativeBlock[] };
    callbacks: ToolExecutionCallbacks;
  }
): Promise<Record<string, unknown>> {
  const { world, agentState, ai, model, lastGeneratedBlocks, callbacks } = ctx;

  switch (name) {
    case 'get_surroundings': {
      const radius = typeof args.radius === 'number' ? args.radius : 6;
      callbacks.onAgentStateChange({ activity: 'thinking', currentAction: `Scanning radius ${radius}` });
      const data = world.getSurroundings(
        agentState.position.x,
        agentState.position.y,
        agentState.position.z,
        radius
      );
      return data;
    }

    case 'move_to': {
      const tx = Number(args.x ?? agentState.position.x);
      const ty = Number(args.y ?? agentState.position.y);
      const tz = Number(args.z ?? agentState.position.z);
      callbacks.onAgentStateChange({
        activity: 'moving',
        currentAction: `Pathfinding to (${Math.round(tx)}, ${Math.round(ty)}, ${Math.round(tz)})`,
      });
      const path = world.findPath(agentState.position, { x: tx, y: ty, z: tz });
      if (path.length === 0) {
        return { success: false, message: 'No valid path found to target.' };
      }
      await callbacks.onAgentMoved(path);
      const finalPos = path[path.length - 1];
      const foundProps = world.collectNearbyProps(finalPos);
      if (foundProps.length > 0) {
        agentState.propsFound += foundProps.length;
        callbacks.onAgentStateChange({ propsFound: agentState.propsFound });
        callbacks.onPropsUpdated(world.props);
        for (const p of foundProps) {
          callbacks.onLogThought('system', `Found ${p.label}!`, `Discovered hidden ${p.label} at (${p.position.x}, ${p.position.y}, ${p.position.z})!`);
        }
      }
      return {
        success: true,
        stepsWalked: path.length,
        finalPosition: finalPos,
        discoveredProps: foundProps.map((p) => p.label),
      };
    }

    case 'place_block': {
      const x = Number(args.x);
      const y = Number(args.y);
      const z = Number(args.z);
      const blockType = String(args.block_type ?? 'stone') as BlockType;
      callbacks.onAgentStateChange({
        activity: 'building',
        currentAction: `Placing ${blockType} at (${x}, ${y}, ${z})`,
      });
      const delta = world.setBlock(x, y, z, blockType);
      if (!delta) {
        return { success: false, error: 'Coordinates out of bounds or invalid block_type.' };
      }
      agentState.blocksPlaced += 1;
      callbacks.onAgentStateChange({ blocksPlaced: agentState.blocksPlaced });
      callbacks.onBlocksUpdated([delta]);
      return { success: true, placed: delta };
    }

    case 'break_block': {
      const x = Number(args.x);
      const y = Number(args.y);
      const z = Number(args.z);
      callbacks.onAgentStateChange({
        activity: 'building',
        currentAction: `Breaking block at (${x}, ${y}, ${z})`,
      });
      const prev = world.getBlock(x, y, z);
      const delta = world.setBlock(x, y, z, 'air');
      if (!delta) {
        return { success: false, error: 'Coordinates out of bounds.' };
      }
      agentState.blocksBroken += 1;
      callbacks.onAgentStateChange({ blocksBroken: agentState.blocksBroken });
      callbacks.onBlocksUpdated([delta]);
      return { success: true, removedBlock: prev, at: { x, y, z } };
    }

    case 'build_structure': {
      const blueprintName = String(args.blueprint_name ?? 'custom');
      const sx = Number(args.start_x ?? agentState.position.x + 2);
      const sy = Number(args.start_y ?? world.getSurfaceY(sx, Number(args.start_z ?? agentState.position.z)) + 1);
      const sz = Number(args.start_z ?? agentState.position.z + 2);

      let customBlocks = Array.isArray(args.blocks)
        ? (args.blocks as RelativeBlock[])
        : undefined;

      // Convenience: if AI calls build_structure('custom', ...) right after run_sandboxed_code
      // without repeating the large JSON array, reuse lastGeneratedBlocks if built-in isn't found
      const result = world.applyBlueprint(blueprintName, sx, sy, sz, customBlocks);
      let finalResult = result;
      if ('error' in result && lastGeneratedBlocks.blocks.length > 0) {
        finalResult = world.applyBlueprint(blueprintName, sx, sy, sz, lastGeneratedBlocks.blocks);
      }

      if ('error' in finalResult) {
        return { success: false, error: finalResult.error };
      }

      callbacks.onAgentStateChange({
        activity: 'building',
        currentAction: `Building ${blueprintName} (${finalResult.deltas.length} blocks)`,
      });

      // Stream blocks in small batches so the user watches the structure materialize live!
      const batchSize = 25;
      for (let i = 0; i < finalResult.deltas.length; i += batchSize) {
        const batch = finalResult.deltas.slice(i, i + batchSize);
        agentState.blocksPlaced += batch.length;
        callbacks.onAgentStateChange({ blocksPlaced: agentState.blocksPlaced });
        callbacks.onBlocksUpdated(batch);
        await new Promise((r) => setTimeout(r, 45));
      }

      return {
        success: true,
        blueprint: blueprintName,
        blocksPlaced: finalResult.deltas.length,
        origin: { x: Math.round(sx), y: Math.round(sy), z: Math.round(sz) },
      };
    }

    case 'web_search': {
      const query = String(args.query ?? '');
      callbacks.onAgentStateChange({
        activity: 'searching',
        currentAction: `Searching web: "${query}"`,
      });
      callbacks.onLogThought('web_search', `Web Search: ${query}`, 'Querying live internet via Google Search Grounding...');
      const result = await webSearch(query, ai, model);
      agentState.searchesPerformed += 1;
      callbacks.onAgentStateChange({ searchesPerformed: agentState.searchesPerformed });
      callbacks.onLogThought('web_search', `Search Results (${result.provider})`, result.summary, {
        sources: result.sources,
      });
      return result as unknown as Record<string, unknown>;
    }

    case 'fetch_webpage': {
      const url = String(args.url ?? '');
      callbacks.onAgentStateChange({
        activity: 'searching',
        currentAction: `Reading webpage`,
      });
      const page = await fetchWebpage(url);
      callbacks.onLogThought('web_search', `Fetched: ${page.title}`, page.text.slice(0, 400), { url: page.url });
      return page;
    }

    case 'run_sandboxed_code': {
      const code = String(args.code ?? '');
      const language = typeof args.language === 'string' ? args.language : undefined;
      callbacks.onAgentStateChange({
        activity: 'computing',
        currentAction: 'Running procedural 3D math script',
      });
      const res = await runSandboxedCode(code, language);
      if (res.blocks.length > 0) {
        lastGeneratedBlocks.blocks = res.blocks;
      }
      callbacks.onLogThought(
        'code_exec',
        `Sandboxed ${res.language} (${res.blocks.length} voxels)`,
        res.error ? `Error: ${res.error}` : res.stdout || `Generated ${res.blocks.length} blocks.`
      );
      return {
        language: res.language,
        stdout: res.stdout,
        generatedBlockCount: res.blocks.length,
        blocksPreview: res.blocks.slice(0, 12),
        note:
          res.blocks.length > 0
            ? 'Blocks saved in buffer. You can now call build_structure with blueprint_name="procedural" (without needing to re-type all blocks) or pass blocks explicitly.'
            : undefined,
        error: res.error,
      };
    }

    case 'speak_to_user': {
      const message = String(args.message ?? '');
      callbacks.onSpeakToUser(message);
      return { success: true };
    }

    case 'log_thought': {
      const thought = String(args.thought ?? '');
      callbacks.onAgentStateChange({ currentThought: thought });
      callbacks.onLogThought('thought', 'Internal Thought', thought);
      return { success: true };
    }

    case 'write_diary': {
      const entry = String(args.entry ?? '').trim();
      const mood = typeof args.mood === 'string' ? (args.mood as AgentMood) : undefined;
      if (entry) {
        callbacks.onWriteDiary(entry, mood);
      }
      return { success: true };
    }

    case 'update_mood': {
      const validMoods = new Set(['curious', 'creative', 'cozy', 'mischievous', 'inspired', 'focused']);
      const moodRaw = String(args.mood ?? 'curious').toLowerCase();
      const mood = (validMoods.has(moodRaw) ? moodRaw : 'curious') as AgentMood;
      const hobby = typeof args.hobby === 'string' && args.hobby.trim() ? args.hobby.trim() : agentState.hobby;
      callbacks.onAgentStateChange({ mood, hobby });
      return { success: true, mood, hobby };
    }

    default:
      return { error: `Unknown tool: ${name}` };
  }
}
