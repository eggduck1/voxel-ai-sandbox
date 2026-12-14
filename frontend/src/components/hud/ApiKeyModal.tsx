import React from 'react';
import { KeyRound, X } from 'lucide-react';
import { useWorldStore } from '../../store/useWorldStore';

export const ApiKeyModal: React.FC = () => {
  const open = useWorldStore((s) => s.apiKeyModalOpen);
  const setOpen = useWorldStore((s) => s.setApiKeyModalOpen);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-cyan-400" />
            <h2 className="font-mono text-sm font-bold text-white">
              Cloud Gemini is not configured
            </h2>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-slate-300 mb-4">
          Pino's AI runs on the cloud server. Add <code className="text-cyan-300">GEMINI_API_KEY</code>{' '}
          to the server environment (Render → your service → Environment) and redeploy. Never paste the
          secret into this browser; it is not stored here.
        </p>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-xl bg-amber-400 px-4 py-1.5 text-xs font-semibold text-stone-950 hover:bg-amber-300"
          >
            Explore the world
          </button>
        </div>
      </div>
    </div>
  );
};
