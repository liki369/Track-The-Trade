'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { formatSignedCurrency } from '@/lib/trading';
import type { Currency, PnlChartProps } from '@/types/journal';

function formatAxisTick(value: number, currency: Currency): string {
  const symbol = currency === 'INR' ? '₹' : '$';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';

  if (abs >= 1_000_000) {
    return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    const k = abs / 1_000;
    return `${sign}${symbol}${k >= 10 ? Math.round(k) : k.toFixed(1)}k`;
  }
  return `${sign}${symbol}${Math.round(abs)}`;
}

export default function PnlChart({
  points,
  currency,
  variant = 'bar-cumulative',
  height = 256,
  emptyMessage = 'No trades in this period yet.',
}: PnlChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const containerRef = useRef<HTMLDivElement>(null);
  const gradientId = useId();

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) {
        setContainerWidth(next);
      }
    };

    update();
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        if (w > 0) {
          setContainerWidth(w);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const hasTrades = points.some((p) => p.tradeCount > 0);
  const isNarrow = containerWidth < 480;
  const svgWidth = Math.max(280, containerWidth);
  const svgHeight = isNarrow ? Math.min(height, 220) : height;
  const padLeft = isNarrow ? 50 : 64;
  const padRight = isNarrow ? 12 : 20;
  const padTop = 18;
  const padBottom = 30;
  const plotWidth = Math.max(120, svgWidth - padLeft - padRight);
  const plotHeight = Math.max(80, svgHeight - padTop - padBottom);

  const valuesForScale =
    variant === 'cumulative-only'
      ? points.flatMap((p) => [p.cumulativePnl, 0])
      : points.flatMap((p) => [p.netPnl, p.cumulativePnl, 0]);

  const rawMin = valuesForScale.length > 0 ? Math.min(...valuesForScale) : 0;
  const rawMax = valuesForScale.length > 0 ? Math.max(...valuesForScale) : 0;
  const span = Math.max(rawMax - rawMin, 100);
  const yMin = rawMin - span * 0.1;
  const yMax = rawMax + span * 0.1;
  const yRange = yMax - yMin || 1;

  const toY = (value: number) =>
    padTop + ((yMax - value) / yRange) * plotHeight;

  const zeroY = toY(0);
  const slotWidth = points.length > 0 ? plotWidth / points.length : plotWidth;
  const barWidth = Math.max(2.5, Math.min(24, slotWidth * 0.62));

  const getCx = (idx: number) => padLeft + idx * slotWidth + slotWidth / 2;

  const linePath = points
    .map((point, idx) => {
      const cx = getCx(idx);
      const cy = toY(point.cumulativePnl);
      return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(2)} ${cy.toFixed(2)}`;
    })
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${getCx(points.length - 1).toFixed(2)} ${zeroY.toFixed(
          2
        )} L ${getCx(0).toFixed(2)} ${zeroY.toFixed(2)} Z`
      : '';

  const clampedIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < points.length
      ? activeIndex
      : null;
  const activePoint = clampedIndex !== null ? points[clampedIndex] : null;

  const tickCount = isNarrow ? 3 : 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, idx) => {
    const val = yMin + (idx / tickCount) * yRange;
    return { val, y: toY(val) };
  });

  // Thin x-axis ticks gracefully based on available width so labels never collide
  const maxXLabels = isNarrow ? 3 : svgWidth < 680 ? 5 : 8;
  const labelStep = Math.max(1, Math.ceil(points.length / maxXLabels));

  function handleKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    if (points.length === 0) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === null ? 0 : Math.min(points.length - 1, prev + 1)
      );
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev === null ? points.length - 1 : Math.max(0, prev - 1)
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(points.length - 1);
    } else if (e.key === 'Escape') {
      setActiveIndex(null);
    }
  }

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      {!hasTrades ? (
        <div
          className="flex items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 text-center text-sm text-[var(--text-secondary)]"
          style={{ height: `${svgHeight}px` }}
        >
          {emptyMessage}
        </div>
      ) : (
        <>
          {/* Legend + Live Point Inspection Strip */}
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-3.5">
              {variant === 'bar-cumulative' && (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs bg-[var(--status-profit)]"
                      aria-hidden="true"
                    />
                    Profit
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs bg-[var(--status-loss)]"
                      aria-hidden="true"
                    />
                    Loss
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-0.5 w-4 rounded-full bg-[var(--accent-primary)]"
                  aria-hidden="true"
                />
                Cumulative P&amp;L
              </span>
            </div>

            <div
              aria-live="polite"
              className="min-h-[28px] flex items-center"
            >
              {activePoint ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 font-mono tabular-nums text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {activePoint.label}
                  </span>
                  {variant === 'bar-cumulative' && (
                    <span
                      className={
                        activePoint.netPnl > 0
                          ? 'text-[var(--status-profit)]'
                          : activePoint.netPnl < 0
                          ? 'text-[var(--status-loss)]'
                          : 'text-[var(--text-secondary)]'
                      }
                    >
                      Period: {formatSignedCurrency(activePoint.netPnl, currency)}
                    </span>
                  )}
                  <span className="text-[var(--accent-primary)] font-semibold">
                    Cum: {formatSignedCurrency(activePoint.cumulativePnl, currency)}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    ({activePoint.tradeCount}{' '}
                    {activePoint.tradeCount === 1 ? 'trade' : 'trades'})
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  Hover, tap, or use ←/→ keys to inspect points
                </span>
              )}
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto select-none rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
              tabIndex={0}
              role="img"
              aria-label="Profit and loss equity curve chart. Use left and right arrow keys to inspect individual periods."
              onKeyDown={handleKeyDown}
              onMouseLeave={() => setActiveIndex(null)}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--accent-primary)"
                    stopOpacity="0.24"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--accent-primary)"
                    stopOpacity="0.02"
                  />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={tick.y}
                    x2={svgWidth - padRight}
                    y2={tick.y}
                    stroke="var(--border-subtle)"
                    strokeOpacity="0.7"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={tick.y + 3.5}
                    textAnchor="end"
                    fill="var(--text-muted)"
                    fontSize={isNarrow ? '9.5' : '10.5'}
                    fontFamily="var(--font-geist-mono), monospace"
                  >
                    {formatAxisTick(tick.val, currency)}
                  </text>
                </g>
              ))}

              {/* Zero baseline */}
              <line
                x1={padLeft}
                y1={zeroY}
                x2={svgWidth - padRight}
                y2={zeroY}
                stroke="var(--border-strong)"
                strokeWidth="1.2"
              />

              {/* Area fill for cumulative-only variant */}
              {variant === 'cumulative-only' && areaPath && (
                <path d={areaPath} fill={`url(#${gradientId})`} />
              )}

              {/* Bars & Interactive Slices */}
              {points.map((point, idx) => {
                const cx = getCx(idx);
                const valY = toY(point.netPnl);
                const rectY = Math.min(valY, zeroY);
                const rectHeight = Math.max(
                  point.tradeCount > 0 ? 3 : 0,
                  Math.abs(valY - zeroY)
                );
                const isActive = clampedIndex === idx;
                const fill =
                  point.netPnl >= 0
                    ? 'var(--status-profit)'
                    : 'var(--status-loss)';

                const showTickLabel =
                  idx % labelStep === 0 ||
                  (points.length > 1 &&
                    idx === points.length - 1 &&
                    idx % labelStep >= Math.ceil(labelStep * 0.6));

                return (
                  <g
                    key={point.key}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() =>
                      setActiveIndex((prev) => (prev === idx ? null : idx))
                    }
                    className="cursor-pointer"
                  >
                    {/* Hit target */}
                    <rect
                      x={padLeft + idx * slotWidth}
                      y={padTop}
                      width={slotWidth}
                      height={plotHeight}
                      fill={
                        isActive ? 'var(--bg-elevated)' : 'transparent'
                      }
                      fillOpacity={isActive ? 0.55 : 0}
                    />

                    {variant === 'bar-cumulative' && point.tradeCount > 0 && (
                      <rect
                        x={cx - barWidth / 2}
                        y={rectY}
                        width={barWidth}
                        height={rectHeight}
                        rx={2}
                        fill={fill}
                        fillOpacity={isActive ? 1 : 0.78}
                      />
                    )}

                    {showTickLabel && (
                      <text
                        x={cx}
                        y={svgHeight - 8}
                        textAnchor={
                          idx === 0
                            ? 'start'
                            : idx === points.length - 1
                            ? 'end'
                            : 'middle'
                        }
                        fill="var(--text-muted)"
                        fontSize={isNarrow ? '9.5' : '10.5'}
                        fontFamily="var(--font-geist-mono), monospace"
                      >
                        {point.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Cumulative P&L line */}
              {points.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Active crosshair + marker */}
              {clampedIndex !== null && points[clampedIndex] && (
                <g pointerEvents="none">
                  <line
                    x1={getCx(clampedIndex)}
                    y1={padTop}
                    x2={getCx(clampedIndex)}
                    y2={padTop + plotHeight}
                    stroke="var(--border-strong)"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <circle
                    cx={getCx(clampedIndex)}
                    cy={toY(points[clampedIndex].cumulativePnl)}
                    r={4.5}
                    fill="var(--accent-primary)"
                    stroke="var(--bg-surface)"
                    strokeWidth="2"
                  />
                </g>
              )}
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
