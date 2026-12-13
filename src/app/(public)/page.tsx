import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Fingerprint,
  Link2,
  Lock,
  Mail,
  ShieldCheck,
  Zap,
  CircleDashed,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Confianza profesional verificable" };

const pillars = [
  { icon: Fingerprint, title: "Identidad verificada", text: "Personas y empresas reales (en la demo, comprobaciones simuladas)." },
  { icon: ShieldCheck, title: "Experiencia acreditada", text: "Historial profesional trazable, acreditado campo a campo." },
  { icon: Zap, title: "Instant Apply", text: "Candidaturas en segundos, sin formularios repetitivos." },
  { icon: Briefcase, title: "Ofertas verificadas", text: "Solo empresas identificadas y responsables publican ofertas." },
];

const problems = [
  ["Experiencias laborales inventadas", "Credenciales profesionales verificables con alcance explícito"],
  ["Empresas falsas", "Verificación de identidad empresarial (KYB)"],
  ["Ofertas fraudulentas", "Publicación restringida a empresas verificadas, moderación y denuncias"],
  ["Rellenar formularios constantemente", "Perfil profesional reutilizable e Instant Apply"],
  ["Procesos de selección opacos", "Seguimiento del estado de cada candidatura"],
  ["Candidaturas masivas sin relevancia", "Requisitos objetivos, límites y controles antiabuso"],
];

const steps = [
  { title: "El usuario añade una experiencia", text: "Empresa, cargo y fechas" },
  { title: "Selecciona método de verificación", text: "RR. HH., correo o documentación" },
  { title: "Se revisan las evidencias", text: "Emisor autorizado o revisión documental" },
  { title: "Se emite una credencial firmada", text: "Datos y alcance de la acreditación" },
  { title: "Se registra una prueba de integridad", text: "Lote anclado; credencial disponible en el perfil" },
];

const methods = [
  { icon: CircleDashed, name: "Declaración del usuario", proves: "Información aportada por la persona", level: "Sin verificar", variant: "neutral" as const },
  { icon: Mail, name: "Correo corporativo", proves: "Control de una dirección del dominio en un momento concreto. No acredita cargo ni fechas.", level: "Parcial", variant: "info" as const },
  { icon: FileText, name: "Contrato o certificado", proves: "Solo los datos presentes en el documento", level: "Documental", variant: "warning" as const },
  { icon: FileText, name: "Informe de vida laboral", proves: "Empleador y periodos; no necesariamente el cargo", level: "Documental oficial", variant: "warning" as const },
  { icon: ShieldCheck, name: "RR. HH. autorizado", proves: "Puesto, fechas y relación laboral", level: "Alta", variant: "success" as const },
];

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="bg-navy-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <Badge variant="demo" className="mb-4">
              Prototipo · datos ficticios
            </Badge>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
              Personas verificadas. Empresas verificadas. Oportunidades reales.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-navy-200">
              Una red profesional donde la trayectoria laboral se puede acreditar, las empresas son verificadas y las candidaturas se realizan en
              segundos. Vendemos confianza, menos fraude y procesos más eficientes; la blockchain es solo infraestructura.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" variant="teal">
                <Link href="/onboarding/candidate">
                  Soy candidato/a <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-navy-600 bg-transparent text-white hover:bg-navy-800">
                <Link href="/onboarding/company">Soy empresa</Link>
              </Button>
              <Button asChild size="lg" variant="link" className="text-teal-300">
                <Link href="/demo">Explorar la demo guiada</Link>
              </Button>
            </div>
          </div>

          {/* Example profile (static illustration with fictional data) */}
          <div className="rounded-2xl bg-white p-5 text-navy-950 shadow-2xl" aria-label="Ejemplo de perfil (ficticio)">
            <div className="h-14 rounded-lg bg-navy-800" />
            <div className="-mt-6 flex items-end gap-3 px-2">
              <span className="grid size-16 place-items-center rounded-full border-4 border-white bg-teal-600 text-xl font-semibold text-white" aria-hidden>
                AM
              </span>
              <div className="pb-1">
                <p className="font-semibold">Alejandro Martínez</p>
                <p className="flex items-center gap-1 text-xs text-teal-700">
                  <CheckCircle2 className="size-3.5" aria-hidden /> Identidad verificada (simulada)
                </p>
              </div>
            </div>
            <p className="mt-2 px-2 text-sm">Senior Software Engineer · España · remoto</p>
            <div className="mt-4 grid grid-cols-3 border-y border-navy-100 py-3 text-center text-sm">
              <div>
                <p className="text-lg font-semibold">8 años</p>
                <p className="text-xs text-navy-600">Declarada</p>
              </div>
              <div>
                <p className="text-lg font-semibold">3/4</p>
                <p className="text-xs text-navy-600">Empleos acreditados</p>
              </div>
              <div>
                <p className="text-lg font-semibold">4</p>
                <p className="text-xs text-navy-600">Credenciales</p>
              </div>
            </div>
            <ol className="mt-4 space-y-3 px-2 text-sm">
              {[
                ["Senior Software Engineer", "NovaTech Solutions", "2023 – Actualidad", "Validado por RR. HH.", ShieldCheck, true],
                ["Backend Developer", "CloudStack Labs", "2020 – 2023", "Validado por la empresa", ShieldCheck, true],
                ["Software Developer", "Digital Systems", "2018 – 2020", "Documentación revisada", FileText, true],
                ["Junior Developer", "WebStudio", "2017", "Pendiente de acreditación", Clock, false],
              ].map(([role, org, period, label, Icon, ok]) => {
                const I = Icon as typeof ShieldCheck;
                return (
                  <li key={role as string} className="flex gap-3">
                    <I className={ok ? "mt-0.5 size-4 text-teal-700" : "mt-0.5 size-4 text-navy-400"} aria-hidden />
                    <div>
                      <p className="font-medium">{role as string}</p>
                      <p className="text-navy-600">
                        {org as string} · {period as string}
                      </p>
                      <p className={ok ? "text-xs text-teal-700" : "text-xs text-navy-500"}>{label as string}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <p className="mt-4 flex items-center gap-1.5 border-t border-navy-100 pt-3 text-xs text-navy-600">
              <Lock className="size-3.5" aria-hidden /> Las credenciales acreditadas disponen de pruebas criptográficas de integridad.
            </p>
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-2xl font-semibold text-navy-950">Una red profesional de confianza verificable</h2>
        <p className="mt-2 max-w-3xl text-navy-600">
          No es «un LinkedIn con blockchain»: tanto candidatos como empresas responden de la veracidad de lo que publican.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border border-navy-100 bg-white p-5">
              <Icon className="size-6 text-teal-700" aria-hidden />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-navy-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Problem / solution */}
      <section className="bg-navy-50">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <h2 className="text-2xl font-semibold text-navy-950">Problemas de ambos lados del mercado</h2>
          <div className="mt-6 overflow-x-auto rounded-xl border border-navy-100 bg-white">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Problemas actuales y solución propuesta</caption>
              <thead className="bg-navy-100/60 text-navy-800">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Problema actual
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Solución de ProofCareer
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {problems.map(([p, s]) => (
                  <tr key={p}>
                    <td className="px-4 py-3">{p}</td>
                    <td className="px-4 py-3 text-navy-700">{s}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="mx-auto max-w-7xl scroll-mt-8 px-4 py-16">
        <h2 className="text-2xl font-semibold text-navy-950">Cómo se acredita una experiencia</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-5">
          {steps.map((s, i) => (
            <li key={s.title} className={i === steps.length - 1 ? "rounded-xl border border-teal-300 bg-teal-50 p-4" : "rounded-xl border border-navy-100 bg-white p-4"}>
              <p className="text-xs font-semibold text-teal-700">Paso {i + 1}</p>
              <p className="mt-1 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-navy-600">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 max-w-3xl text-sm text-navy-600">
          Si la empresa todavía no está registrada, recibe una invitación para acreditar la experiencia. Pero la empresa no tiene poder absoluto: si no
          responde, ha desaparecido o hay un conflicto laboral, la persona puede usar métodos alternativos.
        </p>
      </section>

      {/* Trust model */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <h2 className="text-2xl font-semibold text-navy-950">Qué significa cada sello</h2>
          <p className="mt-2 max-w-3xl text-navy-600">
            Cada dato tiene su propia procedencia y alcance. No calculamos una puntuación única de confianza y nunca inferimos que algo no acreditado
            sea falso.
          </p>
          <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {methods.map(({ icon: Icon, name, proves, level, variant }) => (
              <div key={name} className="rounded-xl border border-navy-100 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-semibold">
                    <Icon className="size-4 text-navy-600" aria-hidden /> {name}
                  </p>
                  <Badge variant={variant}>{level}</Badge>
                </div>
                <p className="mt-2 text-sm text-navy-600">{proves}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-navy-50 p-5">
              <BadgeCheck className="size-6 text-teal-700" aria-hidden />
              <h3 className="mt-2 font-semibold">Firmas y alcance</h3>
              <p className="mt-1 text-sm text-navy-600">
                Cada credencial indica emisor, método, campos acreditados, fecha, caducidad y estado. Las correcciones crean una versión nueva: el
                original firmado nunca se sobrescribe.
              </p>
            </div>
            <div className="rounded-xl bg-navy-50 p-5">
              <Link2 className="size-6 text-teal-700" aria-hidden />
              <h3 className="mt-2 font-semibold">Integridad, no verdad</h3>
              <p className="mt-1 text-sm text-navy-600">
                Solo se anclan raíces de lotes de compromisos criptográficos. Una firma puede ser errónea: por eso existen disputas y revocación.
              </p>
            </div>
            <div className="rounded-xl bg-navy-50 p-5">
              <Building2 className="size-6 text-teal-700" aria-hidden />
              <h3 className="mt-2 font-semibold">Privacidad desde el diseño</h3>
              <p className="mt-1 text-sm text-navy-600">
                Perfil privado por defecto, enlaces que caducan, nada de notificar a tu empresa actual y ninguna evidencia visible para recruiters.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-teal-700 text-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-12 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl font-semibold">Pruébalo con datos ficticios</h2>
            <p className="mt-1 text-teal-50">Cambia de rol en segundos: candidato, RR. HH., recruiter, revisor o administración.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="bg-white text-navy-950 hover:bg-navy-50">
              <Link href="/demo">Abrir la demo</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white bg-transparent text-white hover:bg-teal-800">
              <Link href="/pricing">Ver precios</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
