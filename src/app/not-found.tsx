import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="contenido" tabIndex={-1} className="outline-none mx-auto max-w-lg px-4 py-20 text-center">
      <p className="text-sm font-semibold text-teal-700">404</p>
      <h1 className="mt-2 text-2xl font-semibold text-navy-950">No encontrado o sin acceso</h1>
      <p className="mt-2 text-sm text-navy-600">
        El recurso no existe o pertenece a otra organización o persona. Por seguridad no indicamos cuál de las dos cosas ocurre.
      </p>
      <div className="mt-6 flex justify-center gap-2">
        <Button asChild variant="outline">
          <Link href="/">Inicio</Link>
        </Button>
        <Button asChild>
          <Link href="/demo">Cambiar de rol (demo)</Link>
        </Button>
      </div>
    </main>
  );
}
