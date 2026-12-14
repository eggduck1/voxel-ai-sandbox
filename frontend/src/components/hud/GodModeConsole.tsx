import React, { useEffect, useRef, useState } from 'react';
import {
  MessageSquare,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useWorldStore } from '../../store/useWorldStore';
import { sendUserChat } from '../../hooks/useSocketBridge';

const QUICK_PROMPTS = [
  'Go explore the art studio!',
  'Try to find a hidden paint can!',
  'Write a little diary entry!',
];

export const GodModeConsole: React.FC = () => {
  const chat = useWorldStore((s) => s.chat);
  const agent = useWorldStore((s) => s.agent);
  const [input, setInput] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chat.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    sendUserChat(input.trim());
    setInput('');
  };

  return (
    <section className="fixed left-3 bottom-3 z-20 flex w-[calc(100vw-1.5rem)] max-w-md flex-col rounded-2xl border-2 border-[#2b2142] bg-[#fbf3df]/95 backdrop-blur-md shadow-xl overflow-hidden text-[#231b35]">
      {/* Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b2142]/15 px-3 py-2 bg-[#f3e7c8]">
        <div className="flex items-center gap-1.5">
          <MessageSquare className="h-4 w-4 text-indigo-700" />
          <span className="font-mono text-xs font-extrabold">NOTEBOX</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            title={`Cloud model: ${agent.model}`}
            className="rounded-full border border-[#2b2142]/30 bg-white px-2 py-0.5 text-[10px] font-mono font-semibold text-[#231b35]"
          >
            Gemini Cloud
          </span>

        </div>
      </div>

      {/* Chat History */}
      <div
        ref={chatScrollRef}
        className="max-h-24 min-h-[4.5rem] overflow-y-auto px-3 py-2 space-y-1.5 text-xs sm:max-h-36"
      >
        {chat.length === 0 ? (
          <div className="text-[#231b35]/60 text-[11px] font-mono">
            Leave Pino a note or watch him explore his town...
          </div>
        ) : (
          chat.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl border px-3 py-1.5 leading-snug ${
                  m.sender === 'user'
                    ? 'border-[#2b2142] bg-[#4f46e5] text-white'
                    : 'border-[#2b2142]/25 bg-white text-[#231b35]'
                }`}
              >
                <span
                  className={`mr-1.5 font-mono text-[10px] font-extrabold uppercase ${
                    m.sender === 'user' ? 'text-amber-200' : 'text-indigo-700'
                  }`}
                >
                  {m.sender === 'user' ? 'WEB GUY' : agent.name}
                </span>
                {m.text}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[#2b2142]/10 px-3 py-1.5 bg-[#f7edd2]">
        <Zap className="h-3 w-3 text-amber-600 shrink-0" />
        {QUICK_PROMPTS.map((q, i) => (
          <button
            key={i}
            onClick={() => sendUserChat(q)}
            className="shrink-0 rounded-full border border-[#2b2142]/25 bg-white px-2.5 py-0.5 text-[10px] font-medium text-[#231b35] hover:bg-indigo-50 transition"
          >
            {q.length > 36 ? `${q.slice(0, 34)}...` : q}
          </button>
        ))}
      </div>

      {/* Chat Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[#2b2142]/15 bg-white px-3 py-2"
      >
        <Sparkles className="h-4 w-4 text-indigo-600 shrink-0" />
        <input
          type="text"
          aria-label="Leave Pino a note"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Leave Pino a note..."
          className="flex-1 bg-transparent text-xs text-[#231b35] placeholder-[#231b35]/45 outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="flex items-center gap-1 rounded-full border border-[#2b2142] bg-[#fde047] px-3 py-1 text-xs font-bold text-[#231b35] hover:bg-[#fef08a] disabled:opacity-40 transition"
        >
          <Send className="h-3 w-3" />
          Send
        </button>
      </form>
    </section>
  );
};
