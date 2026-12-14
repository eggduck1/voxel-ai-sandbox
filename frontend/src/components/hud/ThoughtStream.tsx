import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Code2,
  ExternalLink,
  Globe,
  Terminal,
  Wrench,
} from 'lucide-react';
import { useWorldStore } from '../../store/useWorldStore';
import { ThoughtEventType } from '../../types/world';

const EVENT_STYLES: Record<
  ThoughtEventType,
  { border: string; badge: string; icon: React.ReactNode }
> = {
  thought: {
    border: 'border-amber-600/30 bg-[#fef3c7]',
    badge: 'text-amber-900',
    icon: <Brain className="h-3.5 w-3.5 text-amber-700 shrink-0" />,
  },
  web_search: {
    border: 'border-sky-600/30 bg-sky-50',
    badge: 'text-sky-900',
    icon: <Globe className="h-3.5 w-3.5 text-sky-700 shrink-0" />,
  },
  code_exec: {
    border: 'border-pink-600/30 bg-pink-50',
    badge: 'text-pink-900',
    icon: <Code2 className="h-3.5 w-3.5 text-pink-700 shrink-0" />,
  },
  tool_call: {
    border: 'border-indigo-600/30 bg-indigo-50',
    badge: 'text-indigo-900',
    icon: <Wrench className="h-3.5 w-3.5 text-indigo-700 shrink-0" />,
  },
  tool_result: {
    border: 'border-[#2b2142]/15 bg-white',
    badge: 'text-emerald-900',
    icon: <Terminal className="h-3.5 w-3.5 text-emerald-700 shrink-0" />,
  },
  error: {
    border: 'border-rose-500/40 bg-rose-50',
    badge: 'text-rose-900',
    icon: <AlertTriangle className="h-3.5 w-3.5 text-rose-600 shrink-0" />,
  },
  system: {
    border: 'border-emerald-600/30 bg-emerald-50',
    badge: 'text-emerald-900',
    icon: <Terminal className="h-3.5 w-3.5 text-emerald-700 shrink-0" />,
  },
};

export const ThoughtStream: React.FC = () => {
  const thoughts = useWorldStore((s) => s.thoughts);
  const diary = useWorldStore((s) => s.diary);
  const props = useWorldStore((s) => s.props);
  const agent = useWorldStore((s) => s.agent);
  const open = useWorldStore((s) => s.thoughtPanelOpen);
  const setOpen = useWorldStore((s) => s.setThoughtPanelOpen);
  const [tab, setTab] = useState<'thoughts' | 'diary'>('thoughts');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [thoughts.length, diary.length, open, tab]);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed right-3 top-16 z-20 flex items-center gap-1.5 rounded-full border-2 border-[#2b2142] bg-[#fbf3df] px-3.5 py-1.5 text-xs font-mono font-bold text-[#231b35] shadow-lg hover:bg-[#fef3c7] transition"
      >
        <ChevronLeft className="h-4 w-4" />
        Pino&apos;s Brain ({thoughts.length})
      </button>
    );
  }

  return (
    <aside className="fixed left-3 right-3 top-16 bottom-[13rem] z-20 flex w-auto flex-col rounded-2xl border-2 border-[#2b2142] bg-[#fbf3df]/95 backdrop-blur-md shadow-xl overflow-hidden text-[#231b35] sm:left-auto sm:right-3 sm:bottom-3 sm:w-80 md:w-96">
      <div className="flex items-center justify-between border-b border-[#2b2142]/15 bg-[#f3e7c8] px-3 py-2">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setTab('thoughts')}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${
              tab === 'thoughts'
                ? 'bg-[#4f46e5] text-white'
                : 'text-[#231b35]/70 hover:bg-[#2b2142]/10'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            Thoughts
          </button>
          <button
            onClick={() => setTab('diary')}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-bold transition ${
              tab === 'diary'
                ? 'bg-[#4f46e5] text-white'
                : 'text-[#231b35]/70 hover:bg-[#2b2142]/10'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Diary ({diary.length})
          </button>
        </div>

        <button
          onClick={() => setOpen(false)}
          className="rounded-full p-1 text-[#231b35]/70 hover:bg-[#2b2142]/10 transition"
          title="Collapse Panel"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-[#2b2142]/10 bg-[#f7edd2] px-3.5 py-1.5 text-[11px] font-mono text-[#231b35] flex items-center justify-between">
        <span className="truncate font-semibold">{agent.currentAction}</span>
        <span className="ml-2 rounded-full border border-[#2b2142]/25 bg-white px-2 py-0.5 text-[10px] font-bold uppercase">
          {agent.mood}
        </span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === 'diary' ? (
          <>
            <div className="rounded-xl border border-[#2b2142]/20 bg-white p-2.5 space-y-1.5">
              <div className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-indigo-800">
                Alleyway Spray Cans ({agent.propsFound}/{props.length})
              </div>
              {props.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between text-[11px] font-mono ${
                    p.found ? 'text-emerald-700 line-through opacity-75' : 'text-[#231b35]'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {p.found ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Circle className="h-3.5 w-3.5" style={{ color: p.color }} />
                    )}
                    {p.label}
                  </span>
                  <span className="text-[10px] text-[#231b35]/50">
                    ({p.position.x}, {p.position.z})
                  </span>
                </div>
              ))}
            </div>

            {diary.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#231b35]/60 font-mono">
                Pino hasn&apos;t written in his diary yet...
              </div>
            ) : (
              diary.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl border border-[#2b2142]/20 bg-white p-3 space-y-1 shadow-sm"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-indigo-700 font-bold">
                    <span className="uppercase">Mood: {d.mood}</span>
                    <span>
                      {new Date(d.timestamp).toLocaleTimeString([], {
                        hour12: false,
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#231b35]">{d.entry}</p>
                </div>
              ))
            )}
          </>
        ) : thoughts.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#231b35]/60 font-mono">
            Waiting for Pino to wake up...
          </div>
        ) : (
          thoughts.map((entry) => {
            const style = EVENT_STYLES[entry.type] ?? EVENT_STYLES.system;
            const sources = Array.isArray(entry.metadata?.sources)
              ? (entry.metadata?.sources as Array<{ title: string; url: string }>)
              : [];

            return (
              <div
                key={entry.id}
                className={`rounded-xl border p-2.5 text-xs ${style.border}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {style.icon}
                    <span className={`font-mono font-bold truncate ${style.badge}`}>
                      {entry.title}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#231b35]/50 shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString([], {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#231b35] whitespace-pre-wrap break-words">
                  {entry.content}
                </p>
                {sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[#2b2142]/25 bg-white px-2 py-0.5 text-[10px] font-medium text-indigo-800 hover:bg-indigo-50 transition max-w-full truncate"
                      >
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
