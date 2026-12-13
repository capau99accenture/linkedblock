import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { ClaimForm } from "@/components/candidate/claim-form";
import { createClaimAction } from "@/server/actions/candidate";
import { listApprovedEmployers } from "@/server/services/organizations";
import { METHOD_LABEL, METHOD_SCOPE_HELP } from "@/lib/labels";

export const metadata = { title: "Añadir experiencia" };

export default async function NewClaimPage() {
  const employers = await listApprovedEmployers();
  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/app/credentials" className="hover:underline">
            ← Credenciales
          </Link>
        }
        title="Añadir experiencia"
        description="Primero declaras la experiencia; después solicitas su acreditación con el método que prefieras."
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <ClaimForm action={createClaimAction} employers={employers} />
          </CardContent>
        </Card>
        <div className="space-y-3">
          <Alert variant="info" title="Métodos de acreditación disponibles">
            <ul className="mt-1 space-y-2">
              {(["HR_ATTESTATION", "CORPORATE_EMAIL", "DOCUMENT_REVIEW"] as const).map((m) => (
                <li key={m}>
                  <span className="font-medium">{METHOD_LABEL[m]}:</span> {METHOD_SCOPE_HELP[m]}
                </li>
              ))}
            </ul>
          </Alert>
          <Alert variant="warning" title="Sin datos reales">
            Esta demo solo admite datos ficticios. No subas documentos de identidad ni contratos reales.
          </Alert>
        </div>
      </div>
    </>
  );
}
