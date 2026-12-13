import { redirect } from "next/navigation";
import { AppShell, type NavItem } from "@/components/app-shell";
import { AccessDenied } from "@/components/access-denied";
import { getActor } from "@/server/auth/session";
import { canIssueCredentials } from "@/server/auth/actor";
import { prisma } from "@/server/db";
import { MEMBERSHIP_ROLE_LABEL } from "@/lib/labels";

export default async function CompanyLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/demo?next=/company");
  if (actor.role !== "ORG_MEMBER") {
    return (
      <main id="contenido" tabIndex={-1} className="outline-none px-4 py-16">
        <AccessDenied message="Esta área es solo para miembros de empresas. Tu sesión demo tiene otro rol." />
      </main>
    );
  }
  const m = actor.memberships[0];
  const issuer = m ? canIssueCredentials(m) : false;
  const pending = m && issuer ? await prisma.verificationRequest.count({ where: { targetOrgId: m.orgId, status: "PENDING" } }) : 0;
  const items: NavItem[] = [
    { href: "/company", label: "Panel", icon: "dashboard", exact: true },
    { href: "/company/verification", label: "Verificación de empresa", icon: "verification" },
    { href: "/company/team", label: "Equipo", icon: "team" },
    { href: "/company/jobs", label: "Ofertas y ATS", icon: "jobs" },
    { href: "/company/credentials", label: "Credenciales", icon: "credentials", badge: pending },
  ];
  return (
    <AppShell
      area={m ? m.org.legalName : "Empresa"}
      items={m ? items : [{ href: "/company", label: "Panel", icon: "dashboard", exact: true }]}
      userName={actor.name}
      userDetail={m ? MEMBERSHIP_ROLE_LABEL[m.role]! : "Sin organización"}
      homeHref="/company"
    >
      {children}
    </AppShell>
  );
}
