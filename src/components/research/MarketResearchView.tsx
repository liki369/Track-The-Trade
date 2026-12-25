'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { VolumeSurgePlanner } from '@/components/research/VolumeSurgePlanner';

export default function MarketResearchView() {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('XAUUSD');
  const safeFile = selectedSymbol.replace(/[^A-Za-z0-9_-]/g, '_').toLowerCase();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Market Research &amp; Surge Planner
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Historical seasonal volume surge estimator, distribution analysis, and R:R planner (Dukascopy XAUUSD + Yahoo Finance OHLCV).
          </p>
        </div>

        <a
          href={`/api/assets/download?symbol=${encodeURIComponent(selectedSymbol)}`}
          download={`${safeFile}_daily_volume_surge.csv`}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          Download {selectedSymbol} CSV
        </a>
      </div>

      <VolumeSurgePlanner
        selectedSymbol={selectedSymbol}
        onSelectSymbol={setSelectedSymbol}
      />

      <p className="text-[11px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-4">
        Descriptive historical estimates only — verify live market prices and manage risk before executing trades.
      </p>
    </div>
  );
}
