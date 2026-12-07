"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Phone, UserRound } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { mainNav, routes, siteConfig } from "@/config/site";
import { telHref } from "@/lib/contact";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-10 lg:hidden")}
        aria-label="Abrir menu"
      >
        <Menu className="size-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="w-[86%] gap-0 p-0 sm:max-w-sm">
        <div className="border-b px-6 py-5">
          <SheetTitle className="font-heading text-base text-navy-900">Menu</SheetTitle>
        </div>
        <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={close}
                  className="flex rounded-md px-3 py-3 text-base font-medium text-slate-700 hover:bg-slate-100 hover:text-navy-900"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="space-y-2 border-t px-6 py-5">
          <Link href={routes.hire} onClick={close} className={cn(buttonVariants(), "h-11 w-full font-semibold")}>
            Contratar
          </Link>
          <Link
            href={routes.customerArea}
            onClick={close}
            className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full")}
          >
            <UserRound aria-hidden />
            Área do cliente
          </Link>
          <a
            href={telHref(siteConfig.phones[0])}
            className="flex items-center justify-center gap-2 pt-2 text-sm text-muted-foreground hover:text-navy-900"
          >
            <Phone className="size-4" aria-hidden />
            {siteConfig.phones[0].display}
          </a>
        </div>
      </SheetContent>
    </Sheet>
  );
}
