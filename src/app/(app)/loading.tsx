import {
  ChartSkeleton,
  KpiRowSkeleton,
  SkeletonBlock,
  TableSkeleton,
} from '@/components/ui';

export default function AppLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading page">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-7 w-56" />
          <SkeletonBlock className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-9 w-28" />
          <SkeletonBlock className="h-9 w-28" />
        </div>
      </div>

      {/* KPI cards skeleton */}
      <KpiRowSkeleton count={4} />

      {/* Chart skeleton */}
      <ChartSkeleton />

      {/* Table / secondary section skeleton */}
      <TableSkeleton rows={4} />
    </div>
  );
}
