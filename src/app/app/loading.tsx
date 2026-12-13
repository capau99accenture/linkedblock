export default function CandidateLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Cargando…</span>
      <div className="h-7 w-56 animate-pulse rounded bg-navy-100" />
      <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded bg-navy-100" />
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="h-36 animate-pulse rounded-xl bg-navy-100 lg:col-span-2" />
        <div className="h-36 animate-pulse rounded-xl bg-navy-100" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="h-56 animate-pulse rounded-xl bg-navy-100" />
        <div className="h-56 animate-pulse rounded-xl bg-navy-100" />
      </div>
    </div>
  );
}
