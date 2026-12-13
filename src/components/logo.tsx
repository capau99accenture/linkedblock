import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function Logo({ href = "/", inverted = false }: { href?: string; inverted?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-md" aria-label="ProofCareer — inicio">
      <span className={inverted ? "grid size-8 place-items-center rounded-lg bg-white text-navy-900" : "grid size-8 place-items-center rounded-lg bg-navy-900 text-white"}>
        <ShieldCheck className="size-5" aria-hidden />
      </span>
      <span className={inverted ? "text-lg font-semibold tracking-tight text-white" : "text-lg font-semibold tracking-tight text-navy-950"}>
        ProofCareer
      </span>
    </Link>
  );
}
