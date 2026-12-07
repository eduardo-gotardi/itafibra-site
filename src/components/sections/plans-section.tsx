import { Info } from "lucide-react";

import { Container } from "@/components/shared/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { PlansBrowser } from "@/components/plans/plans-browser";
import { PLANS_SOURCE_NOTE } from "@/data/plans.seed";
import type { Plan } from "@/types/plan";

export function PlansSection({ plans }: { plans: Plan[] }) {
  return (
    <section id="planos" className="bg-white py-20 sm:py-24">
      <Container>
        <SectionHeading
          eyebrow="Planos"
          title="Escolha a velocidade ideal para você."
          description="Planos com e sem fidelidade via fibra óptica, além da opção via rádio para sítios."
        />
        <PlansBrowser plans={plans} />
        <p className="mt-8 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {PLANS_SOURCE_NOTE}
        </p>
      </Container>
    </section>
  );
}
