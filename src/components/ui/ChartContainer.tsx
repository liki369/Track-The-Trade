import type { ReactNode } from 'react';
import { ChartSkeleton } from './Skeleton';

export interface ChartContainerProps {
  title: string;
  subtitle?: string;
  controls?: ReactNode;
  legend?: ReactNode;
  loading?: boolean;
  isEmpty?: boolean;
  emptyState?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function ChartContainer({
  title,
  subtitle,
  controls,
  legend,
  loading = false,
  isEmpty = false,
  emptyState,
  children,
  className = '',
}: ChartContainerProps) {
  if (loading) {
    return <ChartSkeleton />;
  }

  return (
    <section
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm ${className}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
        {controls && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {controls}
          </div>
        )}
      </div>

      {legend && <div className="mb-3">{legend}</div>}

      {isEmpty && emptyState ? emptyState : children}
    </section>
  );
}
