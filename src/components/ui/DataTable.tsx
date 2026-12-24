'use client';

import { Fragment, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { SortDirection } from '@/types/journal';
import { Button } from './Button';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  sortKey?: string;
  headerClassName?: string;
  cellClassName?: string;
  render: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowKey: (row: T) => string;
  sortField?: string;
  sortDirection?: SortDirection;
  onSort?: (field: string) => void;
  expandedRowIds?: Record<string, boolean>;
  renderExpandedRow?: (row: T) => ReactNode;
  renderMobileCard?: (row: T) => ReactNode;
  emptyState?: ReactNode;
  page?: number;
  pageSize?: number;
  totalItems?: number;
  onPageChange?: (nextPage: number) => void;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  getRowKey,
  sortField,
  sortDirection,
  onSort,
  expandedRowIds,
  renderExpandedRow,
  renderMobileCard,
  emptyState,
  page,
  pageSize,
  totalItems,
  onPageChange,
  className = '',
}: DataTableProps<T>) {
  if (data.length === 0 && emptyState) {
    return <>{emptyState}</>;
  }

  const totalCount = totalItems ?? data.length;
  const showPagination =
    typeof page === 'number' &&
    typeof pageSize === 'number' &&
    typeof onPageChange === 'function' &&
    totalCount > pageSize;

  const totalPages = showPagination ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1;
  const rangeStart = showPagination ? (page - 1) * pageSize + 1 : 1;
  const rangeEnd = showPagination ? Math.min(totalCount, page * pageSize) : totalCount;

  return (
    <div
      className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden ${className}`}
    >
      {/* Mobile Card View when provided */}
      {renderMobileCard && (
        <div className="divide-y divide-[var(--border-subtle)] sm:hidden">
          {data.map((row) => (
            <div key={getRowKey(row)} className="p-4">
              {renderMobileCard(row)}
            </div>
          ))}
        </div>
      )}

      {/* Desktop / Responsive Table */}
      <div className={renderMobileCard ? 'hidden sm:block overflow-x-auto' : 'overflow-x-auto'}>
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <tr>
              {columns.map((col) => {
                const activeSortKey = col.sortKey ?? col.key;
                const isSorted = Boolean(col.sortable && sortField === activeSortKey);
                const ariaSort: 'ascending' | 'descending' | 'none' | undefined =
                  col.sortable
                    ? isSorted
                      ? sortDirection === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                    : undefined;

                const alignClass =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                    ? 'text-center'
                    : 'text-left';

                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`px-4 py-3 whitespace-nowrap ${alignClass} ${col.headerClassName ?? ''}`}
                  >
                    {col.sortable && onSort ? (
                      <button
                        type="button"
                        onClick={() => onSort(activeSortKey)}
                        className={`inline-flex items-center gap-1.5 font-semibold hover:text-[var(--text-primary)] transition-colors cursor-pointer ${
                          isSorted ? 'text-[var(--accent-primary)]' : ''
                        }`}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          sortDirection === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-subtle)]/70">
            {data.map((row) => {
              const rowKey = getRowKey(row);
              const isExpanded = Boolean(expandedRowIds?.[rowKey]);

              return (
                <Fragment key={rowKey}>
                  <tr className="hover:bg-[var(--bg-elevated)]/55 transition-colors">
                    {columns.map((col) => {
                      const alignClass =
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left';
                      return (
                        <td
                          key={col.key}
                          className={`px-4 py-3.5 align-middle ${alignClass} ${col.cellClassName ?? ''}`}
                        >
                          {col.render(row)}
                        </td>
                      );
                    })}
                  </tr>

                  {isExpanded && renderExpandedRow && (
                    <tr className="bg-[var(--bg-canvas)]/70">
                      <td colSpan={columns.length} className="px-4 py-4">
                        {renderExpandedRow(row)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {showPagination && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <span className="tabular-nums">
            Showing <strong className="text-[var(--text-primary)]">{rangeStart}</strong>–
            <strong className="text-[var(--text-primary)]">{rangeEnd}</strong> of{' '}
            <strong className="text-[var(--text-primary)]">{totalCount}</strong>
          </span>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              Prev
            </Button>
            <span className="px-2 font-mono tabular-nums text-[var(--text-primary)]">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
