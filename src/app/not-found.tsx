import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Container } from "@/components/shared/container";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex flex-1 items-center py-24">
        <Container className="max-w-xl text-center">
          <p className="font-mono text-sm text-brand-600">404</p>
          <h1 className="mt-3 text-3xl font-semibold text-navy-900">Página não encontrada</h1>
          <p className="mt-3 text-muted-foreground">O endereço acessado não existe ou foi movido.</p>
          <Link href="/" className={cn(buttonVariants(), "mt-8 h-11 px-5")}>
            Voltar ao início
          </Link>
        </Container>
      </main>
      <SiteFooter />
    </div>
  );
}
