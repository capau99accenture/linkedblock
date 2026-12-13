"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Bell,
  Briefcase,
  Building2,
  FileCheck2,
  FileSearch,
  Gavel,
  LayoutDashboard,
  Link2,
  Menu,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
  X,
  Lock,
  Send,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { cn, initials } from "@/lib/utils";

const ICONS = {
  dashboard: LayoutDashboard,
  profile: User,
  credentials: FileCheck2,
  jobs: Briefcase,
  applications: Send,
  privacy: Lock,
  org: Building2,
  verification: ShieldCheck,
  team: Users,
  reviews: FileSearch,
  disputes: Gavel,
  reports: ShieldAlert,
  ledger: Link2,
  audit: ScrollText,
  bell: Bell,
} as const;

export type NavIcon = keyof typeof ICONS;
export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  exact?: boolean;
  badge?: number;
}

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium",
                active ? "bg-navy-800 text-white" : "text-navy-100 hover:bg-navy-800/60 hover:text-white",
              )}
            >
              <Icon className="size-4" aria-hidden />
              <span className="flex-1">{item.label}</span>
              {item.badge ? (
                <span className="rounded-full bg-teal-500 px-1.5 text-xs font-semibold text-navy-950" aria-label={`${item.badge} pendientes`}>
                  {item.badge}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({
  area,
  items,
  userName,
  userDetail,
  homeHref,
  children,
}: {
  area: string;
  items: NavItem[];
  userName: string;
  userDetail: string;
  homeHref: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col gap-6 bg-navy-900 p-4">
      <div className="flex items-center justify-between">
        <Logo href={homeHref} inverted />
      </div>
      <p className="px-3 text-xs font-semibold uppercase tracking-wider text-navy-300">{area}</p>
      <nav aria-label={`Navegación de ${area}`} className="flex-1">
        <NavLinks items={items} onNavigate={onNavigate} />
      </nav>
      <div className="flex items-center gap-3 rounded-lg bg-navy-800 p-3">
        <span className="grid size-9 place-items-center rounded-full bg-teal-600 text-sm font-semibold text-white" aria-hidden>
          {initials(userName)}
        </span>
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium text-white">{userName}</p>
          <p className="truncate text-xs text-navy-300">{userDetail}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-2rem)]">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">{sidebar()}</aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-navy-100 bg-white px-4 py-3 lg:hidden">
          <Logo href={homeHref} />
          <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
            <DialogPrimitive.Trigger className="rounded-md p-2 text-navy-900 hover:bg-navy-100" aria-label="Abrir menú de navegación">
              <Menu className="size-6" />
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/50" />
              <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-xl">
                <DialogPrimitive.Title className="sr-only">Menú de {area}</DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">Enlaces de navegación</DialogPrimitive.Description>
                <DialogPrimitive.Close className="absolute right-3 top-4 rounded-md p-1 text-white hover:bg-navy-800" aria-label="Cerrar menú">
                  <X className="size-5" />
                </DialogPrimitive.Close>
                {sidebar(() => setOpen(false))}
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
        </header>
        <main id="contenido" tabIndex={-1} className="outline-none mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
