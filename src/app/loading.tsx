export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10" role="status" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="h-7 w-64 animate-pulse rounded bg-navy-100" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-navy-100" />
        ))}
      </div>
    </div>
  );
}
