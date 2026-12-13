"use client";

import * as React from "react";

const PLANS = [
  { key: "starter", label: "Empresas Starter · 49 €/mes", price: 49, max: 2000, initial: 300 },
  { key: "pro", label: "Empresas Pro · 149 €/mes", price: 149, max: 1000, initial: 150 },
  { key: "enterprise", label: "Enterprise · 499 €/mes", price: 499, max: 200, initial: 20 },
] as const;

const eur = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: true }).format(n);

/** Hypothetical gross MRR scenario — not a sales forecast. */
export function RevenueSimulator() {
  const [counts, setCounts] = React.useState<Record<string, number>>(Object.fromEntries(PLANS.map((p) => [p.key, p.initial])));
  const mrr = PLANS.reduce((s, p) => s + p.price * (counts[p.key] ?? 0), 0);
  return (
    <div className="rounded-xl border border-navy-100 bg-white p-5">
      <h2 className="text-lg font-semibold">Simulador de ingresos recurrentes</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg bg-navy-50 p-4">
          <p className="text-xs text-navy-600">Facturación mensual (MRR)</p>
          <p className="text-2xl font-semibold" aria-live="polite">
            {eur(mrr)}
          </p>
        </div>
        <div className="rounded-lg bg-navy-50 p-4">
          <p className="text-xs text-navy-600">Facturación anualizada (ARR)</p>
          <p className="text-2xl font-semibold">{eur(mrr * 12)}</p>
        </div>
      </div>
      <div className="mt-5 space-y-4">
        {PLANS.map((p) => (
          <div key={p.key}>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor={`sim-${p.key}`} className="font-medium">
                {p.label}
              </label>
              <span className="tabular-nums text-navy-700">
                {counts[p.key]} → {eur(p.price * (counts[p.key] ?? 0))}
              </span>
            </div>
            <input
              id={`sim-${p.key}`}
              type="range"
              min={0}
              max={p.max}
              value={counts[p.key]}
              onChange={(e) => setCounts((c) => ({ ...c, [p.key]: Number(e.target.value) }))}
              className="mt-1 w-full accent-teal-700"
            />
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs text-navy-600">
        Escenario hipotético de ingresos brutos, sin IVA, costes, descuentos ni cancelaciones. No es una previsión de ventas.
      </p>
    </div>
  );
}
