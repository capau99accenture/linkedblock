"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error.digest ?? error.message);
  }, [error]);
  return (
    <main id="contenido" tabIndex={-1} className="outline-none mx-auto max-w-lg px-4 py-20 text-center" role="alert">
      <h1 className="text-2xl font-semibold text-navy-950">Algo ha fallado</h1>
      <p className="mt-2 text-sm text-navy-600">
        No hemos podido cargar esta página. Si estabas en mitad de una acción, comprueba su estado antes de repetirla.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-navy-500">Referencia: {error.digest}</p>}
      <Button className="mt-6" onClick={reset}>
        Reintentar
      </Button>
    </main>
  );
}
