'use client';

import { useEffect, useRef, useState } from 'react';
import { Terminal as TerminalIcon } from 'lucide-react';

export interface TerminalLogEntry {
  id: string;
  tone: 'info' | 'success' | 'error' | 'cmd';
  text: string;
}

interface StrategyTerminalProps {
  logs: TerminalLogEntry[];
  busy: boolean;
  onExecute: (command: string) => Promise<void> | void;
}

const QUICK_COMMANDS = [
  'help',
  'new London Sweep',
  'rename ',
  'save',
  'list',
  'delete',
];

export default function StrategyTerminal({
  logs,
  busy,
  onExecute,
}: StrategyTerminalProps) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;

    setHistory((prev) => [trimmed, ...prev].slice(0, 30));
    setHistoryIdx(-1);
    setInput('');
    await onExecute(trimmed);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIdx = Math.min(history.length - 1, historyIdx + 1);
      if (history[nextIdx] !== undefined) {
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = historyIdx - 1;
      if (nextIdx < 0) {
        setHistoryIdx(-1);
        setInput('');
      } else if (history[nextIdx] !== undefined) {
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    }
  }

  return (
    <div className="rounded-b-2xl border-x border-b border-slate-800 bg-slate-950 font-mono text-xs overflow-hidden">
      {/* Terminal Header & Quick Commands */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/70 px-4 py-2">
        <div className="flex items-center gap-2 text-slate-300">
          <TerminalIcon className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-[11px] font-semibold uppercase tracking-wider">
            Strategy Command Terminal
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => {
                if (cmd.endsWith(' ')) {
                  setInput(cmd);
                  inputRef.current?.focus();
                } else {
                  onExecute(cmd);
                }
              }}
              className="rounded border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400 hover:border-emerald-500/40 hover:text-emerald-300 transition cursor-pointer"
            >
              {cmd.trim()}
            </button>
          ))}
        </div>
      </div>

      {/* Output Log */}
      <div
        ref={logContainerRef}
        onClick={() => inputRef.current?.focus()}
        className="max-h-40 min-h-[112px] overflow-y-auto px-4 py-3 space-y-1 text-xs cursor-text"
      >
        {logs.map((entry) => {
          const color =
            entry.tone === 'success'
              ? 'text-emerald-400'
              : entry.tone === 'error'
              ? 'text-rose-400'
              : entry.tone === 'cmd'
              ? 'text-cyan-300'
              : 'text-slate-400';

          return (
            <div key={entry.id} className={`${color} whitespace-pre-wrap`}>
              {entry.text}
            </div>
          );
        })}
      </div>

      {/* Prompt Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-slate-800/80 bg-slate-950 px-4 py-2.5"
      >
        <span className="text-emerald-400 shrink-0 select-none">
          trader@strategies:~$
        </span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          disabled={busy}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a command: new <name>, rename <name>, save, delete, load <name>, help"
          aria-label="Strategy terminal command input"
          className="w-full bg-transparent text-slate-100 placeholder:text-slate-600 focus:outline-none"
        />
      </form>
    </div>
  );
}
