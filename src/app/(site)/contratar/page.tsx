import type { Metadata } from "next";

import { Container } from "@/components/shared/container";
import { HiringForm } from "@/features/hiring/components/hiring-form";
import { getPlans } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Contratar",
  description: "Solicite a contratação de um plano de internet ITAFIBRA.",
};

type Props = { searchParams: Promise<{ plano?: string }> };

export default async function HirePage({ searchParams }: Props) {
  const { plano } = await searchParams;
  const plans = (await getPlans()).filter((p) => p.status !== "indisponivel");
  const initialPlan = plano ? plans.find((p) => p.slug === plano) : undefined;

  return (
    <section className="bg-grid-light border-b bg-slate-50 py-10 sm:py-14">
      <Container>
        <div className="max-w-2xl">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-600">Contratação</p>
          <h1 className="mt-3 text-3xl font-semibold text-navy-900 sm:text-4xl">Solicite seu plano ITAFIBRA</h1>
          <p className="mt-3 text-muted-foreground">
            Preencha as etapas abaixo. Leva poucos minutos e a nossa equipe confirma tudo com você antes da instalação.
          </p>
        </div>
        <div className="mt-8 sm:mt-10">
          <HiringForm plans={plans} initialPlanId={initialPlan?.id} />
        </div>
      </Container>
    </section>
  );
}
