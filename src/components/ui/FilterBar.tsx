'use client';

import type { ReactNode } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { Button } from './Button';
import { Input } from './Input';

export type DatePreset = '7D' | '30D' | '90D' | 'YTD' | 'ALL';

const DEFAULT_PRESETS: { value: DatePreset; label: string }[] = [
  { value: '7D', label: '7D' },
  { value: '30D', label: '30D' },
  { value: '90D', label: '90D' },
  { value: 'YTD', label: 'YTD' },
  { value: 'ALL', label: 'All' },
];

export interface FilterBarProps {
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    label?: string;
  };
  dateRange?: {
    startDate: string;
    endDate: string;
    onStartDateChange: (value: string) => void;
    onEndDateChange: (value: string) => void;
    onPresetSelect?: (preset: DatePreset) => void;
    activePreset?: DatePreset | null;
    presets?: DatePreset[];
  };
  children?: ReactNode;
  onClear?: () => void;
  hasActiveFilters?: boolean;
  clearLabel?: string;
  className?: string;
}

export function FilterBar({
  search,
  dateRange,
  children,
  onClear,
  hasActiveFilters = false,
  clearLabel = 'Clear Filters',
  className = '',
}: FilterBarProps) {
  const presets = dateRange?.presets
    ? DEFAULT_PRESETS.filter((p) => dateRange.presets!.includes(p.value))
    : DEFAULT_PRESETS;

  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 ${className}`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:flex-wrap">
        {search && (
          <div className="w-full lg:flex-1 lg:min-w-[220px]">
            <Input
              label={search.label ?? 'Search'}
              value={search.value}
              onChange={(e) => search.onChange(e.target.value)}
              placeholder={search.placeholder ?? 'Search symbol, strategy, notes...'}
              leftIcon={<Search className="h-4 w-4" />}
              aria-label={search.label ?? 'Search trades'}
            />
          </div>
        )}

        {children && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end gap-3">
            {children}
          </div>
        )}

        {dateRange && (
          <div className="grid grid-cols-2 sm:flex sm:items-end gap-2.5">
            <Input
              type="date"
              label="From"
              value={dateRange.startDate}
              onChange={(e) => dateRange.onStartDateChange(e.target.value)}
              aria-label="Start date"
              tabularNums
              className="text-xs"
            />
            <Input
              type="date"
              label="To"
              value={dateRange.endDate}
              onChange={(e) => dateRange.onEndDateChange(e.target.value)}
              aria-label="End date"
              tabularNums
              className="text-xs"
            />
          </div>
        )}

        {onClear && hasActiveFilters && (
          <div className="flex items-end">
            <Button
              variant="ghost"
              size="md"
              onClick={onClear}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              {clearLabel}
            </Button>
          </div>
        )}
      </div>

      {dateRange?.onPresetSelect && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]/70">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mr-1.5">
            Range:
          </span>
          {presets.map((preset) => {
            const isActive = dateRange.activePreset === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => dateRange.onPresetSelect!(preset.value)}
                aria-pressed={isActive}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
