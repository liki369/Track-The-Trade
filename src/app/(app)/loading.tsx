export default function AppLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading page">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-lg bg-slate-800/80" />
          <div className="h-4 w-80 max-w-full rounded-md bg-slate-900" />
        </div>
        <div className="h-10 w-32 rounded-xl bg-slate-800/70" />
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-3"
          >
            <div className="h-3.5 w-24 rounded bg-slate-800" />
            <div className="h-7 w-28 rounded bg-slate-800/90" />
            <div className="h-3 w-32 rounded bg-slate-800/60" />
          </div>
        ))}
      </div>

      {/* Main content / chart / table skeleton */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-5 w-40 rounded bg-slate-800" />
          <div className="h-8 w-48 rounded-xl bg-slate-800/70" />
        </div>
        <div className="h-56 w-full rounded-xl bg-slate-950/80 border border-slate-800/60" />
      </div>
    </div>
  );
}
