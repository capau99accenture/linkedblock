export default function AdminLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="h-7 w-72 animate-pulse rounded bg-navy-100" />
      <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-navy-100" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-navy-100" />
        ))}
      </div>
      <div className="mt-6 h-64 animate-pulse rounded-xl bg-navy-100" />
    </div>
  );
}
