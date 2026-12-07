"use client";

import { ClipboardList, Headset, History, LayoutDashboard, Package, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ICONS = {
  painel: LayoutDashboard,
  contratacoes: ClipboardList,
  clientes: Users,
  suporte: Headset,
  planos: Package,
  funcionarios: UserCog,
  atividades: History,
} as const;

export type AdminNavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number };

/** Itens já filtrados pelo perfil no servidor. */
export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Painel da equipe" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex gap-1 lg:flex-col">
        {items.map(({ href, label, icon, badge }) => {
          const Icon = ICONS[icon];
          const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition-colors",
                  active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-navy-900",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span>{label}</span>
                {badge ? (
                  <span className="ml-auto rounded-full bg-brand-600 px-1.5 py-px text-[11px] font-semibold text-white tabular-nums">
                    {badge}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
