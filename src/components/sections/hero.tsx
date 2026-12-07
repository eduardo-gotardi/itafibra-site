import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

import { FiberIllustration } from "./fiber-illustration";

type HeroProps = {
  /** Maior velocidade entre os planos disponíveis (Mbps) */
  maxSpeedMbps: number | null;
  /** Menor mensalidade entre os planos disponíveis (centavos) */
  minPriceCents: number | null;
};

export function Hero({ maxSpeedMbps, minPriceCents }: HeroProps) {
  return (
    <section id="inicio" className="relative isolate overflow-hidden bg-navy-950 text-white">
      <div
        aria-hidden
        className="bg-grid-dark absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_70%_40%,black_20%,transparent_75%)]"
      />
      <div
        aria-hidden
        className="absolute -top-40 right-[-10%] -z-10 h-[520px] w-[520px] rounded-full bg-brand-500/25 blur-[120px]"
      />

      <Container className="grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-8 lg:py-28">
        <Stagger trigger="mount" delay={0.05} step={0.09} className="max-w-xl">
          <StaggerItem y={10}>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-signal-soft">
              <span className="size-1.5 rounded-full bg-signal" aria-hidden />
              Internet fibra óptica
            </p>
          </StaggerItem>

          <StaggerItem y={18}>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.08] text-balance sm:text-5xl lg:text-[3.6rem]">
              Conexão que acompanha <span className="text-signal">o ritmo da sua casa.</span>
            </h1>
          </StaggerItem>

          <StaggerItem as="p" y={18} className="mt-6 max-w-lg text-lg leading-relaxed text-slate-300">
            {maxSpeedMbps ? `Planos de até ${maxSpeedMbps} Mega via fibra óptica` : "Planos via fibra óptica"}, opções
            com e sem fidelidade e internet via rádio para sítios. Escolha o plano ideal e fale direto com a equipe
            ITAFIBRA.
          </StaggerItem>

          <StaggerItem y={18} className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/#planos"
              className={cn(buttonVariants(), "h-12 bg-brand-500 px-6 text-[15px] font-semibold hover:bg-brand-500/90")}
            >
              Conhecer os planos
              <ArrowRight
                aria-hidden
                className="transition-transform duration-200 group-hover/button:translate-x-0.5"
              />
            </Link>
            <Link
              href="/#cobertura"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-12 border-white/20 bg-white/5 px-6 text-[15px] text-white hover:bg-white/10 hover:text-white",
              )}
            >
              <MapPin aria-hidden />
              Verificar cobertura
            </Link>
          </StaggerItem>

          <StaggerItem y={12}>
            <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-white/10 pt-6">
              <div>
                <dt className="text-xs text-slate-400">Velocidade máxima</dt>
                <dd className="mt-1 font-heading text-lg font-semibold sm:text-xl">
                  {maxSpeedMbps ? `${maxSpeedMbps} Mega` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Planos a partir de</dt>
                <dd className="mt-1 font-heading text-lg font-semibold sm:text-xl">
                  {minPriceCents ? formatBRL(minPriceCents).replace(",00", "") : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-400">Zona rural</dt>
                <dd className="mt-1 font-heading text-lg font-semibold sm:text-xl">Via rádio</dd>
              </div>
            </dl>
          </StaggerItem>
        </Stagger>

        <Reveal trigger="mount" delay={0.25} y={24} scale={0.97}>
          <FiberIllustration />
        </Reveal>
      </Container>
    </section>
  );
}
