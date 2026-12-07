"use client";

import { Gauge, Headset, LayoutDashboard, UserRound, Wallet, Wifi } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const items = [
  { href: "/area-do-cliente", label: "Início", icon: LayoutDashboard },
  { href: "/area-do-cliente/pagamentos", label: "Pagamentos", icon: Wallet },
  { href: "/area-do-cliente/plano", label: "Meu plano", icon: Gauge },
  { href: "/area-do-cliente/wifi", label: "Wi-Fi", icon: Wifi },
  { href: "/area-do-cliente/suporte", label: "Suporte", icon: Headset },
  { href: "/area-do-cliente/dados", label: "Meus dados", icon: UserRound },
] as const;

export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Área do cliente" className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
      <ul className="flex gap-1 lg:flex-col">
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === "/area-do-cliente" ? pathname === href : pathname.startsWith(href);
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  active ? "bg-white text-navy-900 shadow-sm ring-1 ring-border" : "text-slate-600 hover:bg-white/70 hover:text-navy-900",
                )}
              >
                <Icon className={cn("size-4", active ? "text-brand-600" : "text-slate-400")} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
