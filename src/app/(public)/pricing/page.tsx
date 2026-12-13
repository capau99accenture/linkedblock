import Link from "next/link";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { RevenueSimulator } from "@/components/public/revenue-simulator";

export const metadata = { title: "Precios" };

const plans = [
  {
    name: "Profesional",
    price: "0 €",
    period: "",
    audience: "Para candidatos",
    features: ["Perfil profesional", "Solicitudes de acreditación", "Instant Apply", "Exportación de datos y CV", "Seguimiento de candidaturas", "Controles de privacidad"],
    cta: { href: "/onboarding/candidate", label: "Crear perfil demo" },
  },
  {
    name: "Empresa gratuita",
    price: "0 €",
    period: "",
    audience: "Para empezar a verificar",
    features: ["Verificación de empresa (KYB)", "Emisión de credenciales", "1 oferta activa", "ATS básico"],
    cta: { href: "/onboarding/company", label: "Registrar empresa demo" },
  },
  {
    name: "Business Starter",
    price: "49 €",
    period: "/mes",
    audience: "Pequeñas empresas",
    features: ["3 ofertas activas", "1 recruiter", "ATS básico", "Emisión de credenciales", "Gestión de candidaturas"],
    cta: { href: "/onboarding/company", label: "Empezar" },
  },
  {
    name: "Business Pro",
    price: "149 €",
    period: "/mes",
    audience: "Equipos de selección",
    features: ["15 ofertas activas", "5 recruiters", "ATS avanzado", "Búsqueda de talento con consentimiento (opt-in)", "Filtros por requisitos objetivos"],
    cta: { href: "/onboarding/company", label: "Empezar" },
    highlight: true,
  },
  {
    name: "Enterprise",
    price: "desde 499 €",
    period: "/mes",
    audience: "Grandes organizaciones",
    features: ["SSO corporativo", "Integraciones HR y ATS", "Emisión masiva", "API de verificación", "Soporte y SLA"],
    cta: { href: "/demo", label: "Ver la demo" },
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14">
      <Badge variant="demo">Precios orientativos</Badge>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-navy-950">Gratis para candidatos. Las empresas pagan por eficiencia.</h1>
      <p className="mt-2 max-w-3xl text-navy-600">
        Modelo B2B SaaS + marketplace de empleo + infraestructura de verificación. Estos precios son hipótesis para validar con un piloto (10
        empresas y 100 profesionales), no precios contrastados con clientes. En la demo no hay pagos.
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {plans.map((p) => (
          <section
            key={p.name}
            aria-labelledby={`plan-${p.name}`}
            className={p.highlight ? "flex flex-col rounded-xl border-2 border-teal-600 bg-white p-5" : "flex flex-col rounded-xl border border-navy-100 bg-white p-5"}
          >
            <h2 id={`plan-${p.name}`} className="font-semibold">
              {p.name}
            </h2>
            <p className="mt-2 text-3xl font-semibold">
              {p.price}
              <span className="text-sm font-normal text-navy-600">{p.period}</span>
            </p>
            <p className="text-sm text-navy-600">{p.audience}</p>
            <ul className="mt-4 flex-1 space-y-2 border-t border-navy-100 pt-4 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-teal-700" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <Button asChild className="mt-5" variant={p.highlight ? "teal" : "outline"}>
              <Link href={p.cta.href}>{p.cta.label}</Link>
            </Button>
          </section>
        ))}
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="rounded-xl border border-navy-100 bg-white p-5">
            <h2 className="text-lg font-semibold">Lo que nunca vendemos</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {[
                "Insignias de confianza: la verificación depende de evidencias, no de lo que pague una persona o empresa.",
                "Datos personales de candidatos.",
                "Posiciones de ranking de candidatos ni visibilidad pagada de perfiles.",
                "Cuotas a candidatos: ninguna oferta puede cobrar por aplicar.",
              ].map((t) => (
                <li key={t} className="flex gap-2">
                  <X className="mt-0.5 size-4 shrink-0 text-red-700" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-navy-100 bg-white p-5">
            <h2 className="text-lg font-semibold">Otras fuentes de ingresos (hipótesis)</h2>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-navy-700">
              <li>Revisión documental avanzada.</li>
              <li>API de verificación para terceros (ProofCareer Trust).</li>
              <li>Integraciones con software de RR. HH. y marca blanca.</li>
            </ul>
          </div>
          <Alert variant="info" title="Qué mediremos en el piloto">
            Tiempo ahorrado, tasa de respuesta, coste por verificación, uso recurrente y disposición a pagar. Probaremos pilotos de pago antes de
            escalar.
          </Alert>
        </div>
        <RevenueSimulator />
      </div>
    </div>
  );
}
