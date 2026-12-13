import Link from "next/link";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getActor, homeFor } from "@/server/auth/session";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="border-b border-navy-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Logo />
          <nav aria-label="Principal" className="flex flex-wrap items-center gap-1 text-sm">
            <Link href="/#como-funciona" className="rounded-md px-3 py-2 text-navy-700 hover:bg-navy-50">
              Cómo funciona
            </Link>
            <Link href="/pricing" className="rounded-md px-3 py-2 text-navy-700 hover:bg-navy-50">
              Precios
            </Link>
            <Link href="/demo" className="rounded-md px-3 py-2 text-navy-700 hover:bg-navy-50">
              Demo
            </Link>
            {actor ? (
              <Button asChild size="sm" className="ml-1">
                <Link href={homeFor(actor)}>Ir a mi panel</Link>
              </Button>
            ) : (
              <Button asChild size="sm" variant="teal" className="ml-1">
                <Link href="/demo">Probar la demo</Link>
              </Button>
            )}
          </nav>
        </div>
      </header>
      <main id="contenido" tabIndex={-1} className="outline-none flex-1">
        {children}
      </main>
      <footer className="border-t border-navy-100 bg-navy-950 text-navy-200">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-sm sm:grid-cols-3">
          <div>
            <p className="font-semibold text-white">ProofCareer (nombre provisional)</p>
            <p className="mt-1 text-xs">
              Prototipo de demostración con datos y empresas ficticias. No es un producto en producción ni ofrece verificación real.
            </p>
          </div>
          <div className="text-xs">
            <p className="font-semibold text-white">Principios</p>
            <ul className="mt-1 space-y-1">
              <li>No vendemos insignias de confianza ni datos personales.</li>
              <li>Sin rankings de pago ni puntuaciones globales de reputación.</li>
              <li>Ninguna oferta puede pedir dinero a los candidatos.</li>
            </ul>
          </div>
          <div className="text-xs">
            <p className="font-semibold text-white">Avisos</p>
            <p className="mt-1">
              El libro mayor es simulado. Una prueba de integridad demuestra que un dato no ha cambiado, no que sea verdadero. Esta demo no
              acredita cumplimiento del RGPD ni de W3C VC 2.0.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
