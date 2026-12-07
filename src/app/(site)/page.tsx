import { About } from "@/components/sections/about";
import { Contact } from "@/components/sections/contact";
import { CoverageCta } from "@/components/sections/coverage-cta";
import { CtaBand } from "@/components/sections/cta-band";
import { Faq } from "@/components/sections/faq";
import { FiberBenefits } from "@/components/sections/fiber-benefits";
import { Hero } from "@/components/sections/hero";
import { PlansSection } from "@/components/sections/plans-section";
import { getPlans } from "@/lib/plans";

// Planos vêm do banco: a página é refeita a cada 5 min e, na hora, quando a
// equipe edita um plano no painel (revalidatePath).
export const revalidate = 300;

export default async function HomePage() {
  const plans = await getPlans();
  const available = plans.filter((p) => p.status !== "indisponivel");
  const speeds = available.map((p) => p.speedMbps).filter((s): s is number => s !== null);
  const prices = available.map((p) => p.monthlyPriceCents);

  return (
    <>
      <Hero
        maxSpeedMbps={speeds.length ? Math.max(...speeds) : null}
        minPriceCents={prices.length ? Math.min(...prices) : null}
      />
      <PlansSection plans={plans} />
      <FiberBenefits />
      <About />
      <CoverageCta />
      <Faq />
      <CtaBand />
      <Contact />
    </>
  );
}
