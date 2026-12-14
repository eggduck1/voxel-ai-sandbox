import React from 'react';
import {
  Camera,
  Eye,
  Heart,
  KeyRound,
  Layers,
  Paintbrush,
  Radio,
  Search,
} from 'lucide-react';
import { useWorldStore } from '../../store/useWorldStore';

export const HudOverlay: React.FC = () => {
  const connected = useWorldStore((s) => s.connected);
  const hasApiKey = useWorldStore((s) => s.hasApiKey);
  const agent = useWorldStore((s) => s.agent);
  const props = useWorldStore((s) => s.props);
  const cameraMode = useWorldStore((s) => s.cameraMode);
  const isPointerLocked = useWorldStore((s) => s.isPointerLocked);
  const setCameraMode = useWorldStore((s) => s.setCameraMode);
  const setApiKeyModalOpen = useWorldStore((s) => s.setApiKeyModalOpen);

  return (
    <>
      {/* Top Cream-Pill Telemetry Bar matching Pino's World */}
      <header className="pointer-events-none fixed top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {/* Brand + Live indicator pill */}
          <div className="flex items-center gap-2 rounded-full border-2 border-[#2b2142] bg-[#fbf3df] px-3.5 py-1.5 shadow-md text-[#231b35]">
            <span className="h-3 w-3 rounded-full border border-[#2b2142] bg-[#6366f1]" />
            <span className="font-mono text-xs font-extrabold tracking-wide">
              PINO&apos;S WORLD
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[#2b2142]/10 px-2 py-0.5 text-[10px] font-mono font-bold">
              <Radio
                className={`h-3 w-3 ${
                  connected ? 'text-emerald-600 animate-pulse' : 'text-rose-600'
                }`}
              />
              {connected ? 'LIVE' : 'OFFLINE'}
            </span>
          </div>

          {/* Mood / Hobby / Props / Stats Pills */}
          <div className="hidden md:flex items-center gap-1.5 rounded-full border-2 border-[#2b2142] bg-[#fbf3df] px-3 py-1.5 text-[11px] font-mono font-semibold text-[#231b35] shadow-md">
            <span className="flex items-center gap-1 text-rose-600">
              <Heart className="h-3 w-3 fill-rose-500 text-rose-600" />
              {agent.mood}
            </span>
            <span className="text-[#2b2142]/30">•</span>
            <span className="max-w-[130px] truncate text-indigo-800">{agent.hobby}</span>
            <span className="text-[#2b2142]/30">•</span>
            <span className="flex items-center gap-1 text-fuchsia-700" title="Spray cans found">
              <Paintbrush className="h-3 w-3" /> {agent.propsFound}/{props.length || 4}
            </span>
            <span className="text-[#2b2142]/30">•</span>
            <span className="flex items-center gap-1 text-violet-700">
              <Layers className="h-3 w-3" /> {agent.blocksPlaced}
            </span>
            <span className="text-[#2b2142]/30">•</span>
            <span className="flex items-center gap-1 text-sky-700">
              <Search className="h-3 w-3" /> {agent.searchesPerformed}
            </span>
          </div>
        </div>

        {/* Camera & Key Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="flex items-center rounded-full border-2 border-[#2b2142] bg-[#fbf3df] p-1 shadow-md">
            <button
              type="button"
              aria-pressed={cameraMode === 'follow'}
              onClick={() => {
                if (document.pointerLockElement) document.exitPointerLock();
                setCameraMode('follow');
              }}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                cameraMode === 'follow'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-[#231b35] hover:bg-[#2b2142]/10'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Follow Pino
            </button>
            <button
              type="button"
              aria-pressed={cameraMode === 'spectator'}
              onClick={() => setCameraMode('spectator')}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                cameraMode === 'spectator'
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-[#231b35] hover:bg-[#2b2142]/10'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Free-Cam
            </button>
          </div>

          <button
            onClick={() => setApiKeyModalOpen(true)}
            title="View cloud Gemini configuration"
            className="flex items-center gap-1.5 rounded-full border-2 border-[#2b2142] bg-[#fbf3df] px-3 py-1.5 text-xs font-bold text-[#231b35] shadow-md transition hover:bg-[#fef3c7]"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {hasApiKey ? 'AI: Gemini Cloud' : 'Set Cloud Key'}
            </span>
          </button>
        </div>
      </header>

      {/* Bottom-Center Signature Video Status Pill ("Pino is ...") */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-10 hidden xl:flex items-center gap-2 rounded-full border-2 border-[#2b2142] bg-[#fbf3df] px-3.5 py-1.5 shadow-lg">
        <span className="h-4 w-4 rounded-full border border-[#2b2142] bg-gradient-to-br from-indigo-400 to-indigo-700" />
        <span className="font-mono text-xs font-bold text-[#231b35]">
          Pino: {agent.currentAction}
        </span>
      </div>

      {/* Spectator Crosshair & Controls Hint */}
      {cameraMode === 'spectator' && (
        <>
          {isPointerLocked && (
            <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
              <div className="h-2.5 w-2.5 rounded-full border-2 border-[#2b2142] bg-[#fde047]" />
            </div>
          )}
          <div className="pointer-events-none fixed top-16 left-1/2 -translate-x-1/2 z-10 rounded-full border-2 border-[#2b2142] bg-[#fbf3df] px-3.5 py-1 text-[11px] font-mono font-semibold text-[#231b35] shadow">
            {isPointerLocked
              ? 'WASD Move • Space/E Up • Shift/Q Down • F Boost • ESC Release Cursor'
              : 'Click 3D town to Mouse-Look • Press [C] to Follow Pino'}
          </div>
        </>
      )}
    </>
  );
};
