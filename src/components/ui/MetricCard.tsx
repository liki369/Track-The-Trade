import type { ReactNode } from 'react';
import { Tooltip } from './Tooltip';

export type MetricCardTone = 'default' | 'profit' | 'loss' | 'accent';

export interface MetricCardProps {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  tooltip?: string;
  icon?: ReactNode;
  tone?: MetricCardTone;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<MetricCardTone, string> = {
  default: 'text-[var(--text-primary)]',
  profit: 'text-[var(--status-profit)]',
  loss: 'text-[var(--status-loss)]',
  accent: 'text-[var(--accent-primary)]',
};

export function MetricCard({
  label,
  value,
  subtext,
  tooltip,
  icon,
  tone = 'default',
  className = '',
}: MetricCardProps) {
  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm transition-colors ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
            {label}
          </span>
          {tooltip && <Tooltip content={tooltip} />}
        </div>
        {icon && (
          <span className="shrink-0 text-[var(--text-muted)]" aria-hidden="true">
            {icon}
          </span>
        )}
      </div>

      <div
        className={`mt-2.5 text-2xl font-bold font-mono tabular-nums tracking-tight ${VALUE_TONE_CLASSES[tone]}`}
      >
        {value}
      </div>

      {subtext && (
        <div className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed">
          {subtext}
        </div>
      )}
    </div>
  );
}
