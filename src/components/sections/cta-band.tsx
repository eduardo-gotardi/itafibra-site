import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { routes } from "@/config/site";
import { cn } from "@/lib/utils";

export function CtaBand() {
  return (
    <section className="bg-white py-16 sm:py-20">
      <Container>
        <Reveal
          y={28}
          scale={0.98}
          className="relative isolate flex flex-col items-start justify-between gap-8 overflow-hidden rounded-xl bg-brand-700 px-8 py-12 text-white sm:px-12 lg:flex-row lg:items-center"
        >
          <div aria-hidden className="bg-grid-dark absolute inset-0 -z-10 opacity-60" />
          <div className="max-w-xl">
            <h2 className="text-2xl font-semibold sm:text-3xl">Pronto para se conectar?</h2>
            <p className="mt-3 text-brand-100">
              Escolha seu plano e solicite a contratação. Nossa equipe confirma os detalhes com você.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href={routes.hire}
              className={cn(
                buttonVariants(),
                "h-12 bg-white px-6 text-[15px] font-semibold text-brand-800 hover:bg-brand-50",
              )}
            >
              Contratar agora
              <ArrowRight
                aria-hidden
                className="transition-transform duration-200 group-hover/button:translate-x-0.5"
              />
            </Link>
            <Link
              href="/#planos"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-12 border-white/30 bg-transparent px-6 text-[15px] text-white hover:bg-white/10 hover:text-white",
              )}
            >
              Ver planos
            </Link>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
