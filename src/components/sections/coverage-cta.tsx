import { MapPinned, MessageCircle, Phone } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { siteConfig } from "@/config/site";
import { telHref, whatsappHref } from "@/lib/contact";
import { cn } from "@/lib/utils";

/**
 * Fase 1: apenas chamada para contato. A consulta automática por CEP/endereço,
 * baseada nas regiões cadastradas pelos funcionários, entra na Fase 7.
 * Nenhum resultado de cobertura é exibido sem confirmação na base.
 */
export function CoverageCta() {
  const phone = siteConfig.phones[0];
  return (
    <section id="cobertura" className="bg-slate-50 py-20 sm:py-24">
      <Container>
        <Reveal
          y={28}
          scale={0.98}
          className="relative isolate grid overflow-hidden rounded-xl border bg-white lg:grid-cols-[1.2fr_1fr]"
        >
          <div className="p-8 sm:p-12">
            <SectionHeading
              eyebrow="Cobertura"
              title="A ITAFIBRA atende o seu endereço?"
              description="Informe seu endereço à nossa equipe e confirmamos a disponibilidade de fibra ou rádio para a sua região."
            />
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href={whatsappHref(phone, "Olá! Gostaria de verificar se a ITAFIBRA atende o meu endereço.")}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants(), "h-11 px-5 font-semibold")}
              >
                <MessageCircle aria-hidden />
                Consultar pelo WhatsApp
              </a>
              <a href={telHref(phone)} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-5")}>
                <Phone aria-hidden />
                Ligar {phone.display}
              </a>
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              Em breve: consulta de cobertura on-line por CEP diretamente no site.
            </p>
          </div>
          <div aria-hidden className="bg-grid-light relative hidden min-h-64 border-l bg-brand-50/60 lg:block">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative flex size-40 items-center justify-center">
                <span className="absolute inset-0 rounded-full border border-brand-200" />
                <span className="absolute inset-6 rounded-full border border-brand-200" />
                <span className="absolute inset-10 animate-ring-soft rounded-full border border-brand-500/40" />
                <span className="absolute inset-12 rounded-full bg-brand-100" />
                <MapPinned className="relative size-9 text-brand-700" strokeWidth={1.6} />
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
