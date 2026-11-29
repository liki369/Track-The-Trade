'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, GitBranch, Pencil } from 'lucide-react';
import { useAppContext } from '@/components/AppProvider';
import FlowChecklistTree from '@/components/FlowChecklistTree';

export default function StrategyDetailPage() {
  const params = useParams<{ id: string }>();
  const { strategies, openNewTradeModal } = useAppContext();

  const strategy = strategies.find((s) => s.id === params.id);

  if (!strategy) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center space-y-4">
        <p className="text-base font-semibold text-slate-200">
          Strategy not found
        </p>
        <p className="text-xs text-slate-400">
          It may have been deleted or not saved yet.
        </p>
        <Link
          href="/strategies"
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Strategies
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/strategies"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-emerald-400 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Strategies
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-100">
              {strategy.name}
            </h1>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                strategy.is_active
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
            >
              {strategy.is_active ? 'Active' : 'Paused'}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-400">
              <GitBranch className="h-3.5 w-3.5 text-cyan-400" />
              {strategy.rules?.length ?? 0} nodes
            </span>
          </div>
        </div>

        <Link
          href={`/strategies?edit=${strategy.id}`}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 hover:border-emerald-500/50 hover:text-emerald-300 px-4 py-2 text-xs font-semibold text-slate-200 transition"
        >
          <Pencil className="h-3.5 w-3.5" />
          Edit in Flowchart Studio
        </Link>
      </div>

      <FlowChecklistTree strategy={strategy} onLogTrade={openNewTradeModal} />
    </div>
  );
}
