import { redirect } from "next/navigation";
import { AppShell, type NavItem } from "@/components/app-shell";
import { AccessDenied } from "@/components/access-denied";
import { getActor } from "@/server/auth/session";
import { prisma } from "@/server/db";

export default async function CandidateLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) redirect("/demo?next=/app");
  if (actor.role !== "CANDIDATE") {
    return (
      <main id="contenido" tabIndex={-1} className="outline-none px-4 py-16">
        <AccessDenied message="Esta área es solo para candidatos. Tu sesión demo tiene otro rol." />
      </main>
    );
  }
  const unread = await prisma.notification.count({ where: { userId: actor.userId, readAt: null } });
  const items: NavItem[] = [
    { href: "/app", label: "Inicio", icon: "dashboard", exact: true, badge: unread },
    { href: "/app/profile", label: "Mi perfil", icon: "profile" },
    { href: "/app/credentials", label: "Credenciales", icon: "credentials" },
    { href: "/app/jobs", label: "Ofertas", icon: "jobs" },
    { href: "/app/applications", label: "Candidaturas", icon: "applications" },
    { href: "/app/settings/privacy", label: "Privacidad", icon: "privacy" },
  ];
  return (
    <AppShell area="Candidato" items={items} userName={actor.name} userDetail="Candidato/a" homeHref="/app">
      {children}
    </AppShell>
  );
}
