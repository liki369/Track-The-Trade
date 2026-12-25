'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';

export interface AssetSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  quoteType: string;
  source: string;
}

const QUICK_ASSETS: Array<{ symbol: string; label: string }> = [
  { symbol: 'XAUUSD', label: 'XAUUSD' },
  { symbol: 'SI=F', label: 'Silver (SI=F)' },
  { symbol: 'GLD', label: 'GLD' },
  { symbol: 'BTC-USD', label: 'BTC-USD' },
  { symbol: 'ETH-USD', label: 'ETH-USD' },
  { symbol: 'EURUSD=X', label: 'EURUSD' },
  { symbol: 'GBPUSD=X', label: 'GBPUSD' },
  { symbol: 'SPY', label: 'SPY' },
  { symbol: 'AAPL', label: 'AAPL' },
  { symbol: 'CL=F', label: 'Crude (CL=F)' },
];

const searchCache = new Map<string, AssetSearchResult[]>();

interface AssetSearchBarProps {
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  isLoadingAsset: boolean;
}

export function AssetSearchBar({
  selectedSymbol,
  onSelectSymbol,
  isLoadingAsset,
}: AssetSearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AssetSearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      return;
    }

    const cacheKey = q.toLowerCase();
    const cached = searchCache.get(cacheKey);
    if (cached) {
      const id = window.setTimeout(() => {
        setResults(cached);
        setActiveIndex(0);
        setOpen(true);
      }, 0);
      return () => window.clearTimeout(id);
    }

    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/assets/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { results?: AssetSearchResult[]; error?: string };
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Asset search failed.');
        const list = data.results ?? [];
        searchCache.set(cacheKey, list);
        setResults(list);
        setActiveIndex(0);
        setOpen(true);
      } catch (err: unknown) {
        if (!cancelled && !(err instanceof DOMException && err.name === 'AbortError')) {
          setSearchError(err instanceof Error ? err.message : 'Unable to search assets.');
          setResults([]);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 140);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleChoose = (sym: string) => {
    onSelectSymbol(sym.toUpperCase());
    setQuery('');
    setOpen(false);
    setResults([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (!open || results.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      if (!open || results.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (open && results[activeIndex]) {
        handleChoose(results[activeIndex].symbol);
      } else if (query.trim()) {
        handleChoose(query.trim());
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div ref={wrapperRef} className="relative flex-1 min-w-0">
          <div className="relative flex items-center">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onFocus={() => {
                if (results.length > 0) setOpen(true);
              }}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                if (!next.trim()) {
                  setResults([]);
                  setSearchError(null);
                  setSearching(false);
                  setOpen(false);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search any asset (XAUUSD, BTC-USD, AAPL, EURUSD, Silver, SPY, NVDA…)"
              aria-label="Search market asset symbol or name"
              className="w-full h-10 pl-9 pr-16 text-sm text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-xl placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
            />
            <div className="absolute right-2.5 flex items-center gap-1.5">
              {(searching || isLoadingAsset) && (
                <Loader2
                  className="w-4 h-4 text-[var(--text-muted)] animate-spin"
                  aria-hidden="true"
                />
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setResults([]);
                    setOpen(false);
                  }}
                  aria-label="Clear search"
                  className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {open && (results.length > 0 || searchError) && (
            <div
              role="listbox"
              aria-label="Matching assets"
              className="absolute z-40 left-0 right-0 mt-1.5 bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-xl shadow-2xl max-h-[300px] overflow-y-auto divide-y divide-[var(--border-subtle)]"
            >
              {searchError ? (
                <div className="px-4 py-3 text-xs text-[var(--status-loss)]">{searchError}</div>
              ) : (
                results.map((item, idx) => (
                  <button
                    key={`${item.symbol}-${item.exchange}`}
                    type="button"
                    role="option"
                    aria-selected={idx === activeIndex}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleChoose(item.symbol)}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      idx === activeIndex
                        ? 'bg-[var(--accent-soft)]'
                        : 'hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {item.symbol}
                        </span>
                        <span className="text-xs text-[var(--text-secondary)] truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {item.quoteType}
                        <span aria-hidden="true"> · </span>
                        {item.exchange}
                        <span aria-hidden="true"> · </span>
                        {item.source}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[var(--accent-primary)] shrink-0 whitespace-nowrap">
                      Analyze
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={!query.trim() || searching}
          onClick={() => {
            if (results[0]) handleChoose(results[0].symbol);
            else if (query.trim()) handleChoose(query.trim());
          }}
          className="h-10 px-4 text-xs font-semibold text-[var(--accent-primary-fg)] bg-[var(--accent-primary)] rounded-xl hover:bg-[var(--accent-primary-hover)] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Load Asset
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-[var(--text-muted)] mr-1 whitespace-nowrap">
          Free no-key feeds:
        </span>
        {QUICK_ASSETS.map((item) => {
          const active = selectedSymbol.toUpperCase() === item.symbol.toUpperCase();
          return (
            <button
              key={item.symbol}
              type="button"
              onClick={() => handleChoose(item.symbol)}
              className={`px-2.5 py-1 text-[11px] font-mono rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] border-[var(--accent-primary)] font-semibold'
                  : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
