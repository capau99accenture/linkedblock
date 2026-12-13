import { redirect } from "next/navigation";
import { AppShell, type NavItem } from "@/components/app-shell";
import { AccessDenied } from "@/components/access-denied";
import { getActor } from "@/server/auth/session";
import { USER_ROLE_LABEL } from "@/lib/labels";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/demo?next=/admin");
  if (actor.role !== "PLATFORM_ADMIN" && actor.role !== "REVIEWER") {
    return (
      <main id="contenido" tabIndex={-1} className="outline-none px-4 py-16">
        <AccessDenied message="Esta área es solo para el equipo de la plataforma (administración y revisión documental)." />
      </main>
    );
  }
  // Least privilege: reviewers only see their assigned review queue.
  const items: NavItem[] =
    actor.role === "REVIEWER"
      ? [{ href: "/admin/reviews", label: "Mis revisiones", icon: "reviews" }]
      : [
          { href: "/admin", label: "Resumen y auditoría", icon: "audit", exact: true },
          { href: "/admin/organizations", label: "Empresas (KYB)", icon: "org" },
          { href: "/admin/reviews", label: "Revisión documental", icon: "reviews" },
          { href: "/admin/disputes", label: "Disputas", icon: "disputes" },
          { href: "/admin/reports", label: "Denuncias y moderación", icon: "reports" },
          { href: "/admin/ledger", label: "Libro mayor (simulado)", icon: "ledger" },
        ];
  return (
    <AppShell area="Plataforma" items={items} userName={actor.name} userDetail={USER_ROLE_LABEL[actor.role]!} homeHref={actor.role === "REVIEWER" ? "/admin/reviews" : "/admin"}>
      {children}
    </AppShell>
  );
}
