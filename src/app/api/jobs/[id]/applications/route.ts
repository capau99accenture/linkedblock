import { NextResponse } from "next/server";
import { apiRoute } from "@/server/api";
import { listJobApplicants, submitApplication } from "@/server/services/applications";

/** Instant Apply. 201 for a new application, 200 when the same idempotency key is replayed. */
export const POST = apiRoute<{ id: string }>(async ({ actor, params, body }) => {
  const { application, replayed } = await submitApplication(actor, params.id, body);
  return NextResponse.json(
    { applicationId: application.id, receiptHash: application.receiptHash, status: application.status, replayed },
    { status: replayed ? 200 : 201, headers: { "Cache-Control": "no-store" } },
  );
});

/** ATS listing for the owning organization (EMPLOYER_ADMIN / RECRUITER). Other tenants get 404. */
export const GET = apiRoute<{ id: string }>(async ({ actor, params, req }) => {
  const url = new URL(req.url);
  const { job, requirements, applicants } = await listJobApplicants(actor, params.id, {
    stage: url.searchParams.get("stage") ?? "",
    requirement: url.searchParams.get("requirement") ?? "",
  });
  return {
    job: { id: job.id, title: job.title, status: job.status },
    requirements,
    applicants: applicants.map((a) => ({
      id: a.id,
      status: a.status,
      submittedAt: a.submittedAt,
      receiptHash: a.receiptHash,
      snapshot: a.snapshot,
      events: a.events.map((e) => ({ status: e.status, createdAt: e.createdAt })),
    })),
  };
});
