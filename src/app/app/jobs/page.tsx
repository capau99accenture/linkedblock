import Link from "next/link";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { EmptyState } from "@/components/empty-state";
import { JobCard } from "@/components/domain";
import { getActor } from "@/server/auth/session";
import { listPublicJobs } from "@/server/services/jobs";
import { guarded } from "@/server/page-guard";
import { CONTRACT_LABEL, WORK_MODE_LABEL } from "@/lib/labels";

export const metadata = { title: "Ofertas" };

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function JobsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const actor = await getActor();
  const filters = { q: one(sp.q), workMode: one(sp.workMode), contract: one(sp.contract), minSalary: one(sp.minSalary) };
  const { data: jobs } = await guarded(() => listPublicJobs(filters, actor?.userId));
  if (!jobs) return null;
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <>
      <PageHeader
        title="Ofertas verificadas"
        description="Solo publican empresas verificadas. Todas las ofertas incluyen salario, modalidad, contrato y requisitos objetivos. Ninguna puede pedirte dinero."
      />
      <Card className="mb-6">
        <CardContent className="p-4">
          <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Filtrar ofertas">
            <Field label="Buscar" htmlFor="q" className="lg:col-span-2">
              <Input id="q" name="q" defaultValue={filters.q} placeholder="Puesto, tecnología o ciudad" maxLength={80} />
            </Field>
            <Field label="Modalidad" htmlFor="workMode">
              <Select id="workMode" name="workMode" defaultValue={filters.workMode}>
                <option value="">Todas</option>
                {Object.entries(WORK_MODE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Contrato" htmlFor="contract">
              <Select id="contract" name="contract" defaultValue={filters.contract}>
                <option value="">Todos</option>
                {Object.entries(CONTRACT_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Salario máximo desde (€)" htmlFor="minSalary">
              <Input id="minSalary" name="minSalary" type="number" min={0} step={1000} inputMode="numeric" defaultValue={filters.minSalary} />
            </Field>
            <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
              <Button type="submit">
                <Search aria-hidden /> Filtrar
              </Button>
              {hasFilters && (
                <Button asChild variant="ghost">
                  <Link href="/app/jobs">Quitar filtros</Link>
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <p className="mb-3 text-sm text-navy-600" aria-live="polite">
        {jobs.length} {jobs.length === 1 ? "oferta" : "ofertas"}
      </p>
      {jobs.length === 0 ? (
        <EmptyState
          title="No hay ofertas con estos filtros"
          description="Prueba a ampliar la búsqueda o quitar filtros."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/app/jobs">Ver todas</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.map((j) => (
            <JobCard key={j.id} job={j} href={`/app/jobs/${j.id}`} applied={j.applied} />
          ))}
        </div>
      )}
    </>
  );
}
