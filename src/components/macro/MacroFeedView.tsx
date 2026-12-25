'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Clock,
  ExternalLink,
  Globe,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  MacroCategory,
  MacroFeedResponse,
  MacroImpact,
} from '@/lib/macro/types';

function formatTimeAgo(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffMin = Math.round((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

function formatExpiresIn(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '—';
  const diffMin = Math.round((ts - Date.now()) / 60_000);
  if (diffMin <= 0) return 'Expired';
  if (diffMin < 60) return `Expires in ${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 48) return `Expires in ${diffHr}h`;
  return `Expires in ${Math.round(diffHr / 24)}d`;
}

function impactBadgeClasses(impact: MacroImpact): string {
  if (impact === 'high') {
    return 'bg-[var(--status-loss-bg)] text-[var(--status-loss)] border-[var(--status-loss)]/30';
  }
  if (impact === 'medium') {
    return 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/30';
  }
  return 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]';
}

export default function MacroFeedView() {
  const [data, setData] = useState<MacroFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [purgeMessage, setPurgeMessage] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'all' | 'alerts' | 'feed'>('all');
  const [impactFilter, setImpactFilter] = useState<'all' | MacroImpact>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | MacroCategory>('all');

  const loadFeed = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const res = await fetch('/api/macro/feed');
      const json = (await res.json()) as MacroFeedResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Failed to load macro feed.');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load macro feed.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/macro/feed')
      .then(async (res) => {
        const json = (await res.json()) as MacroFeedResponse & { error?: string };
        if (!res.ok) throw new Error(json.error || 'Failed to load macro feed.');
        return json;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load macro feed.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handlePurgeOutdated() {
    setRefreshing(true);
    setPurgeMessage(null);
    try {
      const res = await fetch('/api/macro/cleanup', { method: 'POST' });
      const json = (await res.json()) as {
        deleted_events?: number;
        deleted_snapshots?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || 'Cleanup failed.');
      setPurgeMessage(
        json.message ??
          `Purged ${json.deleted_events ?? 0} outdated events and ${json.deleted_snapshots ?? 0} expired snapshots.`
      );
      await loadFeed(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to purge outdated items.');
      setRefreshing(false);
    }
  }

  const filteredEvents = useMemo(() => {
    const items = data?.events ?? [];
    return items.filter((ev) => {
      if (typeFilter === 'alerts' && !ev.is_alert) return false;
      if (typeFilter === 'feed' && ev.is_alert) return false;
      if (impactFilter !== 'all' && ev.impact !== impactFilter) return false;
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      return true;
    });
  }, [data, typeFilter, impactFilter, categoryFilter]);

  const alertCount = useMemo(
    () => (data?.events ?? []).filter((e) => e.is_alert).length,
    [data]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Macro Feed &amp; Upcoming Alerts
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Live macroeconomic benchmarks, news feeds, and volatility alerts powered by{' '}
            <span className="font-mono text-xs text-[var(--accent-primary)]">yfinance</span>{' '}
            with automatic expiry cleanup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void handlePurgeOutdated()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Purge Outdated
          </button>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void loadFeed(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-primary-fg)] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh Feed
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {purgeMessage && (
        <div className="rounded-xl border border-[var(--status-profit)]/30 bg-[var(--status-profit-bg)] px-4 py-2.5 text-xs text-[var(--status-profit)]">
          {purgeMessage}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[var(--status-loss)]/30 bg-[var(--status-loss-bg)] px-4 py-3 text-xs text-[var(--status-loss)]">
          {error}
        </div>
      )}

      {/* Macro Benchmark Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Global Macro Benchmarks
            </h2>
          </div>
          {data && (
            <span className="text-[11px] font-mono text-[var(--text-muted)]">
              {data.source === 'supabase'
                ? 'Synced Supabase Macro DB'
                : 'Live Yahoo Finance Feed'}{' '}
              · Updated {formatTimeAgo(data.updated_at)}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(data?.snapshots ?? []).map((snap) => {
              const change = snap.change_pct ?? 0;
              const isPos = change > 0;
              const isNeg = change < 0;
              return (
                <div
                  key={snap.symbol}
                  className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono font-semibold text-[var(--accent-primary)] truncate">
                        {snap.symbol}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">
                        {snap.name}
                      </p>
                    </div>
                    {isPos ? (
                      <TrendingUp className="h-4 w-4 shrink-0 text-[var(--status-profit)]" />
                    ) : isNeg ? (
                      <TrendingDown className="h-4 w-4 shrink-0 text-[var(--status-loss)]" />
                    ) : null}
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)]">
                      {snap.price.toLocaleString(undefined, { maximumFractionDigits: 3 })}
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isPos
                          ? 'text-[var(--status-profit)]'
                          : isNeg
                          ? 'text-[var(--status-loss)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {change > 0 ? '+' : ''}
                      {change.toFixed(2)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Filters & Feed List */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BellRing className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Upcoming Alerts &amp; Economic Feed
            </h2>
            <span className="rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
              {alertCount} active {alertCount === 1 ? 'alert' : 'alerts'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'alerts' | 'feed')}
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="all">All Items</option>
              <option value="alerts">Alerts Only</option>
              <option value="feed">News &amp; Feed Only</option>
            </select>

            <select
              aria-label="Filter by impact"
              value={impactFilter}
              onChange={(e) => setImpactFilter(e.target.value as 'all' | MacroImpact)}
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="all">All Impact</option>
              <option value="high">High Impact</option>
              <option value="medium">Medium Impact</option>
              <option value="low">Low Impact</option>
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | MacroCategory)}
              className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="all">All Categories</option>
              <option value="fx">FX / DXY</option>
              <option value="rates">Rates / Yields</option>
              <option value="commodities">Commodities</option>
              <option value="volatility">Volatility (VIX)</option>
              <option value="indices">Indices</option>
              <option value="inflation">Inflation</option>
              <option value="employment">Employment</option>
              <option value="news">News</option>
            </select>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {loading ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              Loading macro feed &amp; alerts...
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <AlertTriangle className="h-6 w-6 mx-auto text-[var(--text-muted)]" />
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No active macro alerts match these filters
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Outdated events are automatically purged once expired. Run{' '}
                <code className="font-mono text-[11px]">scripts/sync_macro_yfinance.py</code>{' '}
                to populate scheduled macro news &amp; alerts into the separate Supabase macro DB.
              </p>
            </div>
          ) : (
            filteredEvents.map((ev) => (
              <article
                key={ev.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 hover:bg-[var(--bg-elevated)]/40 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold uppercase ${impactBadgeClasses(
                        ev.impact
                      )}`}
                    >
                      {ev.impact}
                    </span>
                    <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-mono uppercase text-[var(--text-secondary)]">
                      {ev.is_alert ? 'ALERT' : ev.category}
                    </span>
                    {ev.symbol && (
                      <span className="text-[11px] font-mono font-semibold text-[var(--accent-primary)]">
                        {ev.symbol}
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                    {ev.title}
                  </h3>

                  {ev.summary && (
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {ev.summary}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                    <span>{ev.source}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatExpiresIn(ev.expires_at)}
                    </span>
                  </div>
                </div>

                {ev.source_url && (
                  <a
                    href={ev.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent-primary)]/50 px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 whitespace-nowrap transition-colors"
                  >
                    Source
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
