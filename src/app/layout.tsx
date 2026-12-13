import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SkipLink } from "@/components/skip-link";
import { DemoBanner } from "@/components/demo-banner";
import { getActor } from "@/server/auth/session";

export const metadata: Metadata = {
  title: { default: "ProofCareer — Confianza profesional verificable (DEMO)", template: "%s · ProofCareer (DEMO)" },
  description:
    "Prototipo de red profesional con credenciales laborales verificables, empresas verificadas, ofertas legítimas e Instant Apply. Datos ficticios.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#132338",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  return (
    <html lang="es">
      <body>
        <SkipLink />
        <DemoBanner actor={actor} />
        {children}
      </body>
    </html>
  );
}
