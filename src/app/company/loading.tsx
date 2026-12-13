export default function CompanyLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="h-7 w-64 animate-pulse rounded bg-navy-100" />
      <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-navy-100" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-navy-100" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="h-64 animate-pulse rounded-xl bg-navy-100 lg:col-span-2" />
        <div className="h-64 animate-pulse rounded-xl bg-navy-100" />
      </div>
    </div>
  );
}
