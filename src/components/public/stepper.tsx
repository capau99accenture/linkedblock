import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Progreso">
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li
            key={s}
            aria-current={active ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
              active ? "border-teal-600 bg-teal-50 text-teal-900" : done ? "border-navy-200 bg-white text-navy-700" : "border-navy-100 bg-navy-50 text-navy-500",
            )}
          >
            <span className={cn("grid size-5 place-items-center rounded-full text-[11px]", done ? "bg-teal-700 text-white" : active ? "bg-navy-900 text-white" : "bg-navy-200 text-navy-700")}>
              {done ? <Check className="size-3" aria-hidden /> : n}
            </span>
            {s}
            {done && <span className="sr-only">(completado)</span>}
          </li>
        );
      })}
    </ol>
  );
}
