'use client';

import { useState } from 'react';
import { formatSignedCurrency, type PnlChartPoint } from '@/lib/trading';
import type { Currency } from '@/types/database';

interface PnlChartProps {
  points: PnlChartPoint[];
  currency: Currency;
  emptyMessage?: string;
}

export default function PnlChart({
  points,
  currency,
  emptyMessage = 'No trades in this period yet.',
}: PnlChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const hasTrades = points.some((p) => p.tradeCount > 0);
  const width = 920;
  const height = 260;
  const padLeft = 64;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 34;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const allValues = points.flatMap((p) => [p.netPnl, p.cumulativePnl, 0]);
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const span = Math.max(rawMax - rawMin, 100);
  const yMin = rawMin - span * 0.1;
  const yMax = rawMax + span * 0.1;
  const yRange = yMax - yMin || 1;

  const toY = (value: number) =>
    padTop + ((yMax - value) / yRange) * plotHeight;

  const zeroY = toY(0);
  const slotWidth = points.length > 0 ? plotWidth / points.length : plotWidth;
  const barWidth = Math.max(3, Math.min(22, slotWidth * 0.62));

  const linePath = points
    .map((point, idx) => {
      const cx = padLeft + idx * slotWidth + slotWidth / 2;
      const cy = toY(point.cumulativePnl);
      return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(2)} ${cy.toFixed(2)}`;
    })
    .join(' ');

  const hoveredPoint =
    hoveredIndex !== null && points[hoveredIndex] ? points[hoveredIndex] : null;

  const tickCount = 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, idx) => {
    const val = yMin + (idx / tickCount) * yRange;
    return { val, y: toY(val) };
  });

  const labelStep = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div className="relative w-full">
      {!hasTrades ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/50 text-sm text-slate-400">
          {emptyMessage}
        </div>
      ) : (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                Profit Period
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                Loss Period
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 bg-cyan-400" />
                Cumulative P&amp;L
              </span>
            </div>

            {hoveredPoint ? (
              <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950 px-3 py-1 font-mono text-xs">
                <span className="text-slate-300">{hoveredPoint.label}</span>
                <span
                  className={
                    hoveredPoint.netPnl > 0
                      ? 'text-emerald-400'
                      : hoveredPoint.netPnl < 0
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }
                >
                  Net: {formatSignedCurrency(hoveredPoint.netPnl, currency)}
                </span>
                <span className="text-cyan-300">
                  Cum: {formatSignedCurrency(hoveredPoint.cumulativePnl, currency)}
                </span>
                <span className="text-slate-500">
                  ({hoveredPoint.tradeCount}{' '}
                  {hoveredPoint.tradeCount === 1 ? 'trade' : 'trades'})
                </span>
              </div>
            ) : (
              <span className="text-slate-500">
                Hover bars to inspect period P&amp;L
              </span>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-64 w-full min-w-[540px] select-none"
              role="img"
              aria-label="Profit and loss visualization chart"
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {/* Horizontal grid lines */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={tick.y}
                    x2={width - padRight}
                    y2={tick.y}
                    stroke="#1e293b"
                    strokeDasharray="3 4"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fill="#64748b"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {Math.round(tick.val)}
                  </text>
                </g>
              ))}

              {/* Zero baseline */}
              <line
                x1={padLeft}
                y1={zeroY}
                x2={width - padRight}
                y2={zeroY}
                stroke="#475569"
                strokeWidth="1.2"
              />

              {/* Bars */}
              {points.map((point, idx) => {
                const cx = padLeft + idx * slotWidth + slotWidth / 2;
                const valY = toY(point.netPnl);
                const rectY = Math.min(valY, zeroY);
                const rectHeight = Math.max(
                  point.tradeCount > 0 ? 3 : 0,
                  Math.abs(valY - zeroY)
                );
                const isHovered = hoveredIndex === idx;
                const fill =
                  point.netPnl >= 0 ? '#10b981' : '#f43f5e';

                return (
                  <g
                    key={point.key}
                    onMouseEnter={() => setHoveredIndex(idx)}
                    className="cursor-pointer"
                  >
                    {/* Invisible hover hit area */}
                    <rect
                      x={padLeft + idx * slotWidth}
                      y={padTop}
                      width={slotWidth}
                      height={plotHeight}
                      fill={isHovered ? 'rgba(148,163,184,0.06)' : 'transparent'}
                    />

                    {point.tradeCount > 0 && (
                      <rect
                        x={cx - barWidth / 2}
                        y={rectY}
                        width={barWidth}
                        height={rectHeight}
                        rx={2}
                        fill={fill}
                        fillOpacity={isHovered ? 1 : 0.78}
                      />
                    )}

                    {idx % labelStep === 0 && (
                      <text
                        x={cx}
                        y={height - 10}
                        textAnchor="middle"
                        fill="#64748b"
                        fontSize="10"
                        fontFamily="monospace"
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
                  stroke="#22d3ee"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Hovered point marker */}
              {hoveredIndex !== null && points[hoveredIndex] && (
                <circle
                  cx={padLeft + hoveredIndex * slotWidth + slotWidth / 2}
                  cy={toY(points[hoveredIndex].cumulativePnl)}
                  r={4.5}
                  fill="#22d3ee"
                  stroke="#020617"
                  strokeWidth="2"
                />
              )}
            </svg>
          </div>
        </>
      )}
    </div>
  );
}
