import Link from "next/link";
import { UserRound } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { Logo } from "@/components/shared/logo";
import { mainNav, routes } from "@/config/site";
import { cn } from "@/lib/utils";

import { HeaderShell } from "./header-shell";
import { MobileNav } from "./mobile-nav";

export function SiteHeader() {
  return (
    <HeaderShell>
      <Container className="flex h-16 items-center justify-between gap-6 lg:h-[72px]">
        <Logo priority className="h-8 lg:h-9" />

        <nav aria-label="Navegação principal" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors duration-200 hover:bg-slate-100 hover:text-navy-900"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href={routes.customerArea}
            className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-3 text-slate-700")}
          >
            <UserRound aria-hidden />
            Área do cliente
          </Link>
          <Link href={routes.hire} className={cn(buttonVariants(), "h-10 px-4 font-semibold")}>
            Contratar
          </Link>
        </div>

        <MobileNav />
      </Container>
    </HeaderShell>
  );
}
