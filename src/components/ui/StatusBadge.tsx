import type { ReactNode } from 'react';

export type StatusBadgeTone =
  | 'profit'
  | 'loss'
  | 'neutral'
  | 'accent'
  | 'warn'
  | 'draft'
  | 'active'
  | 'archived';

export interface StatusBadgeProps {
  tone?: StatusBadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  profit:
    'bg-[var(--status-profit-bg)] text-[var(--status-profit)] border-[var(--status-profit)]/25',
  active:
    'bg-[var(--status-profit-bg)] text-[var(--status-profit)] border-[var(--status-profit)]/25',
  loss:
    'bg-[var(--status-loss-bg)] text-[var(--status-loss)] border-[var(--status-loss)]/25',
  warn:
    'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/25',
  draft:
    'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn)]/25',
  accent:
    'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]/30',
  neutral:
    'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  archived:
    'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]',
};

export function StatusBadge({
  tone = 'neutral',
  children,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
