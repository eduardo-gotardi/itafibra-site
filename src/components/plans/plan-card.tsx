import Link from "next/link";
import { Check } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { routes } from "@/config/site";
import { splitPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type Plan, planCategoryLabels, planStatusLabels } from "@/types/plan";

export function PlanCard({ plan }: { plan: Plan }) {
  const { reais, centavos } = splitPrice(plan.monthlyPriceCents);
  const unavailable = plan.status === "indisponivel";
  const featured = plan.featured && !unavailable;

  return (
    <article
      className={cn(
        "relative flex h-full flex-col rounded-lg border bg-white p-6 transition-[transform,box-shadow,border-color] duration-300 ease-(--ease-out-quint) hover:-translate-y-1 hover:shadow-xl hover:shadow-navy-900/[0.07]",
        featured ? "border-brand-500 ring-1 ring-brand-500 hover:shadow-brand-700/15" : "hover:border-brand-200",
        unavailable && "opacity-70",
      )}
    >
      {featured && plan.featuredLabel ? (
        <span className="absolute -top-3 left-6 rounded-sm bg-brand-600 px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-white">
          {plan.featuredLabel}
        </span>
      ) : null}

      <header className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-navy-900">{plan.name}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{planCategoryLabels[plan.category]}</p>
        </div>
        <Badge
          variant="outline"
          className={cn(
            "shrink-0 gap-1.5 font-normal",
            plan.status === "disponivel" && "border-emerald-200 bg-emerald-50 text-emerald-800",
            plan.status === "sob-consulta" && "border-amber-200 bg-amber-50 text-amber-800",
            unavailable && "text-muted-foreground",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "size-1.5 rounded-full",
              plan.status === "disponivel"
                ? "bg-emerald-500"
                : plan.status === "sob-consulta"
                  ? "bg-amber-500"
                  : "bg-slate-400",
            )}
          />
          {planStatusLabels[plan.status]}
        </Badge>
      </header>

      <div className="mt-6 flex items-baseline gap-1.5 border-b pb-6">
        {plan.speedMbps ? (
          <>
            <span className="font-heading text-5xl font-semibold tracking-tight text-navy-900">{plan.speedMbps}</span>
            <span className="font-mono text-sm font-medium text-brand-600">Mbps</span>
          </>
        ) : (
          <span className="font-heading text-xl font-semibold text-navy-900 sm:text-2xl">Velocidade sob consulta</span>
        )}
      </div>

      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{plan.description}</p>

      <ul className="mt-5 space-y-2.5 text-sm">
        {plan.benefits.map((benefit) => (
          <li key={benefit} className="flex gap-2.5 text-slate-700">
            <Check className="mt-0.5 size-4 shrink-0 text-brand-600" strokeWidth={2.2} aria-hidden />
            {benefit}
          </li>
        ))}
      </ul>

      <div className="mt-auto pt-7">
        <p className="flex items-baseline text-navy-900">
          <span className="mr-1 text-sm font-medium">R$</span>
          <span className="font-heading text-3xl font-semibold">{reais}</span>
          <span className="text-sm font-semibold">,{centavos}</span>
          <span className="ml-1 text-sm text-muted-foreground">/mês</span>
        </p>
        {unavailable ? (
          <span
            className={cn(buttonVariants({ variant: "secondary" }), "mt-4 h-11 w-full cursor-not-allowed")}
            aria-disabled
          >
            Indisponível no momento
          </span>
        ) : (
          <Link
            href={`${routes.hire}?plano=${plan.slug}`}
            className={cn(
              buttonVariants({ variant: featured ? "default" : "outline" }),
              "mt-4 h-11 w-full font-semibold",
              !featured && "border-brand-200 text-brand-700 hover:bg-brand-50 hover:text-brand-800",
            )}
          >
            Contratar este plano
          </Link>
        )}
      </div>
    </article>
  );
}
