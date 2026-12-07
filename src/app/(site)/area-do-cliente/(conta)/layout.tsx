import { LogOut } from "lucide-react";

import { Container } from "@/components/shared/container";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/features/customer-area/actions";
import { AccountNav } from "@/features/customer-area/components/account-nav";
import { requireCustomer } from "@/features/customer-area/session";

/**
 * Moldura da conta. A guarda também roda em cada página e em cada ação
 * (layouts não re-renderizam em toda navegação).
 */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const context = await requireCustomer();
  const firstName = context.customer.fullName.split(" ")[0];

  return (
    <section className="border-b bg-slate-50">
      <Container className="py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-medium tracking-[0.18em] text-brand-600 uppercase">Área do cliente</p>
            <h1 className="mt-2 text-2xl font-semibold text-navy-900 sm:text-3xl">Olá, {firstName}</h1>
          </div>
          <form action={signOutAction}>
            <Button type="submit" variant="outline" className="h-10 bg-white px-4">
              <LogOut aria-hidden />
              Sair
            </Button>
          </form>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
          <AccountNav />
          <div className="min-w-0 space-y-6">{children}</div>
        </div>
      </Container>
    </section>
  );
}
