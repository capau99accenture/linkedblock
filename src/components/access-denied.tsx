import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AccessDenied({ message, code = 403 }: { message?: string; code?: 403 | 404 }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-white p-8 text-center" role="alert">
      <ShieldX className="mx-auto mb-3 size-10 text-red-700" aria-hidden />
      <h1 className="text-xl font-semibold text-navy-950">Acceso denegado</h1>
      <p className="mt-2 text-sm text-navy-700">
        {message ?? "Tu rol actual no tiene permiso para ver esta sección. Las comprobaciones se hacen en el servidor."}
      </p>
      <p className="mt-1 text-xs text-navy-500">Código HTTP equivalente: {code}</p>
      <Button asChild className="mt-5" variant="outline">
        <Link href="/demo">Cambiar de rol (demo)</Link>
      </Button>
    </div>
  );
}
