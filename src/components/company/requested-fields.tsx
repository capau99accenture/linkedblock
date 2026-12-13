import { Badge } from "@/components/ui/badge";
import { FIELD_LABEL } from "@/lib/labels";

/** Fields a candidate asked to verify. Neutral on purpose: requested is not the same as attested. */
export function RequestedFields({ fields }: { fields: string[] }) {
  if (fields.length === 0) return <span className="text-xs text-navy-500">—</span>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Campos solicitados">
      {fields.map((f) => (
        <li key={f}>
          <Badge variant="neutral">{FIELD_LABEL[f] ?? f}</Badge>
        </li>
      ))}
    </ul>
  );
}
