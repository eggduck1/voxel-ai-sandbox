import React from 'react';
import { useSocketBridge } from './hooks/useSocketBridge';
import { VoxelWorldCanvas } from './components/scene/VoxelWorldCanvas';
import { HudOverlay } from './components/hud/HudOverlay';
import { ThoughtStream } from './components/hud/ThoughtStream';
import { GodModeConsole } from './components/hud/GodModeConsole';
import { ApiKeyModal } from './components/hud/ApiKeyModal';

export function App() {
  useSocketBridge();

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <VoxelWorldCanvas />
      <HudOverlay />
      <ThoughtStream />
      <GodModeConsole />
      <ApiKeyModal />
    </main>
  );
}

export default App;
