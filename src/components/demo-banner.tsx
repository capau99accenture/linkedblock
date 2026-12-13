import Link from "next/link";
import { FlaskConical } from "lucide-react";
import type { Actor } from "@/server/auth/actor";
import { USER_ROLE_LABEL, MEMBERSHIP_ROLE_LABEL } from "@/lib/labels";

/** Always-visible DEMO label: fictional data, simulated verification and ledger, demo role switch. */
export function DemoBanner({ actor }: { actor: Actor | null }) {
  const m = actor?.memberships[0];
  return (
    <div className="border-b border-amber-300 bg-amber-100 text-amber-950" role="region" aria-label="Aviso de demostración">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-1.5 text-xs">
        <p className="flex items-center gap-1.5 font-medium">
          <FlaskConical className="size-3.5" aria-hidden />
          <span className="rounded bg-amber-950 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-50">Demo</span>
          Datos ficticios · verificación y libro mayor simulados · no usar con datos reales
        </p>
        <p className="flex items-center gap-2">
          {actor ? (
            <span>
              Sesión demo: <strong>{actor.name}</strong> ({m ? `${MEMBERSHIP_ROLE_LABEL[m.role]} · ${m.org.legalName}` : USER_ROLE_LABEL[actor.role]})
            </span>
          ) : (
            <span>Sin sesión demo</span>
          )}
          <Link href="/demo" className="font-semibold underline underline-offset-2">
            Cambiar rol
          </Link>
        </p>
      </div>
    </div>
  );
}
