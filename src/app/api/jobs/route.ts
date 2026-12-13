import { apiRoute } from "@/server/api";
import { createJob, listPublicJobs } from "@/server/services/jobs";

/** Public listing of published jobs from verified employers (internal fields stripped). */
export const GET = apiRoute(async ({ req }) => {
  const sp = new URL(req.url).searchParams;
  const filters = {
    q: sp.get("q") ?? undefined,
    workMode: sp.get("workMode") ?? undefined,
    contract: sp.get("contract") ?? undefined,
    minSalary: sp.get("minSalary") ?? undefined,
  };
  const jobs = await listPublicJobs(filters);
  return {
    jobs: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      org: { legalName: j.org.legalName, kybStatus: j.org.kybStatus },
      location: j.location,
      workMode: j.workMode,
      contract: j.contract,
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      currency: j.currency,
      period: j.period,
      skills: j.skills,
      expiresAt: j.expiresAt,
    })),
  };
});

export const POST = apiRoute(async ({ actor, body }) => createJob(actor, body), { status: 201 });
