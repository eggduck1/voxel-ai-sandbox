import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BLOCK_TYPE_TO_ID, BlockType, RelativeBlock } from '../world/types.js';

const execFileAsync = promisify(execFile);

export interface SandboxExecutionResult {
  language: 'javascript' | 'python';
  stdout: string;
  blocks: RelativeBlock[];
  error?: string;
}

const VALID_BLOCKS = new Set(Object.keys(BLOCK_TYPE_TO_ID).filter((b) => b !== 'air'));

function sanitizeBlocks(raw: unknown): RelativeBlock[] {
  if (!Array.isArray(raw)) return [];
  const result: RelativeBlock[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const dx = Number(rec.dx ?? rec.x);
    const dy = Number(rec.dy ?? rec.y);
    const dz = Number(rec.dz ?? rec.z);
    const bt = String(rec.block_type ?? rec.type ?? 'stone') as BlockType;
    if (
      Number.isFinite(dx) &&
      Number.isFinite(dy) &&
      Number.isFinite(dz) &&
      (VALID_BLOCKS.has(bt) || bt === 'air')
    ) {
      result.push({
        dx: Math.round(dx),
        dy: Math.round(dy),
        dz: Math.round(dz),
        block_type: bt,
      });
    }
    if (result.length >= 1500) break;
  }
  return result;
}

function detectLanguage(code: string, explicit?: string): 'javascript' | 'python' {
  if (explicit === 'python' || explicit === 'py') return 'python';
  if (explicit === 'javascript' || explicit === 'js') return 'javascript';
  if (/^\s*(def |import math|import json|for .+ in range\(|print\()/m.test(code) && !/\b(const|let|function)\b/.test(code)) {
    return 'python';
  }
  return 'javascript';
}

export async function runSandboxedCode(
  code: string,
  explicitLanguage?: string
): Promise<SandboxExecutionResult> {
  const language = detectLanguage(code, explicitLanguage);

  if (language === 'javascript') {
    const logs: string[] = [];
    const emittedBlocks: RelativeBlock[] = [];

    const sandboxContext = {
      Math,
      JSON,
      Array,
      Object,
      Number,
      String,
      Boolean,
      console: {
        log: (...args: unknown[]) => {
          if (logs.length < 200) {
            logs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
          }
        },
      },
      emitBlock: (dx: number, dy: number, dz: number, block_type: string = 'stone') => {
        if (emittedBlocks.length < 1500) {
          const sanitized = sanitizeBlocks([{ dx, dy, dz, block_type }]);
          if (sanitized.length > 0) emittedBlocks.push(sanitized[0]);
        }
      },
      blocks: [] as unknown[],
    };

    try {
      const script = new vm.Script(code);
      const context = vm.createContext(sandboxContext);
      const returned = script.runInContext(context, { timeout: 2500 });

      const fromArray = sanitizeBlocks(sandboxContext.blocks);
      const fromReturn = sanitizeBlocks(returned);
      const merged = emittedBlocks.length > 0 ? emittedBlocks : fromArray.length > 0 ? fromArray : fromReturn;

      let stdout = logs.join('\n').slice(0, 4000);
      if (merged.length === 0 && stdout.trim().startsWith('[')) {
        try {
          const parsed = JSON.parse(stdout);
          const parsedBlocks = sanitizeBlocks(parsed);
          return { language, stdout, blocks: parsedBlocks };
        } catch {
          // ignore
        }
      }

      if (!stdout && merged.length > 0) {
        stdout = `Generated ${merged.length} blocks.`;
      }

      return { language, stdout, blocks: merged };
    } catch (err) {
      return {
        language,
        stdout: logs.join('\n').slice(0, 2000),
        blocks: [],
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Python sandboxed execution: static guard + isolated python3 -I subprocess with timeout
  const forbiddenPattern =
    /\b(__import__|open|exec|eval|compile|os|sys|subprocess|socket|urllib|http|requests|pathlib|shutil|ctypes|importlib|builtins|pty|fcntl)\b/;
  if (forbiddenPattern.test(code)) {
    return {
      language: 'python',
      stdout: '',
      blocks: [],
      error:
        'Python sandbox only permits pure math/json procedural generation (disallowed module or builtin detected).',
    };
  }

  const wrapper = `
import math, json
_emitted_blocks = []
def emit_block(dx, dy, dz, block_type="stone"):
    if len(_emitted_blocks) < 1500:
        _emitted_blocks.append({"dx": int(round(dx)), "dy": int(round(dy)), "dz": int(round(dz)), "block_type": str(block_type)})

blocks = []
${code}
if len(_emitted_blocks) > 0:
    print("__BLOCKS_JSON__:" + json.dumps(_emitted_blocks))
elif isinstance(blocks, list) and len(blocks) > 0:
    print("__BLOCKS_JSON__:" + json.dumps(blocks[:1500]))
`;

  try {
    const { stdout, stderr } = await execFileAsync('/opt/homebrew/bin/python3', ['-I', '-c', wrapper], {
      timeout: 3000,
      maxBuffer: 512 * 1024,
      cwd: '/tmp',
      env: {},
    });

    const lines = stdout.split('\n');
    let parsedBlocks: RelativeBlock[] = [];
    const cleanLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('__BLOCKS_JSON__:')) {
        try {
          parsedBlocks = sanitizeBlocks(JSON.parse(line.slice('__BLOCKS_JSON__:'.length)));
        } catch {
          // ignore
        }
      } else {
        cleanLines.push(line);
      }
    }

    return {
      language: 'python',
      stdout: (cleanLines.join('\n').trim() || (stderr ? stderr.trim() : '')).slice(0, 4000),
      blocks: parsedBlocks,
    };
  } catch (err) {
    return {
      language: 'python',
      stdout: '',
      blocks: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
