"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { cn } from "@/lib/utils";
import { type Plan, type PlanCategory, planCategoryLabels } from "@/types/plan";

import { PlanCard } from "./plan-card";

const categoryOrder: PlanCategory[] = ["fidelidade", "sem-fidelidade", "radio"];

export function PlansBrowser({ plans }: { plans: Plan[] }) {
  const categories = useMemo(() => categoryOrder.filter((c) => plans.some((p) => p.category === c)), [plans]);
  const [active, setActive] = useState<PlanCategory | undefined>(categories[0]);

  if (plans.length === 0 || !active) {
    return (
      <p className="mt-12 rounded-lg border border-dashed p-10 text-center text-muted-foreground">
        Nenhum plano disponível no momento. Fale com a nossa equipe.
      </p>
    );
  }

  const visible = plans.filter((p) => p.category === active);

  return (
    <div className="mt-10">
      <Reveal
        role="tablist"
        aria-label="Tipo de plano"
        y={10}
        className="inline-flex max-w-full flex-wrap gap-1 rounded-lg border bg-slate-50 p-1"
      >
        {categories.map((category) => {
          const selected = category === active;
          const count = plans.filter((p) => p.category === category).length;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              id={`tab-${category}`}
              aria-selected={selected}
              aria-controls="planos-lista"
              onClick={() => setActive(category)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                selected ? "text-navy-900" : "text-slate-600 hover:text-navy-900",
              )}
            >
              {selected ? (
                <motion.span
                  layoutId="plan-tab-indicator"
                  aria-hidden
                  className="absolute inset-0 rounded-md bg-white shadow-sm ring-1 ring-border"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="relative">{planCategoryLabels[category]}</span>
              <span
                className={cn(
                  "relative rounded-sm px-1.5 font-mono text-[11px] transition-colors duration-200",
                  selected ? "bg-brand-50 text-brand-700" : "bg-slate-200/70 text-slate-500",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </Reveal>

      <Stagger
        key={active}
        id="planos-lista"
        role="tabpanel"
        aria-labelledby={`tab-${active}`}
        step={0.07}
        className={cn(
          "mt-8 grid gap-5 pt-3",
          visible.length >= 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:max-w-4xl",
          visible.length === 1 && "sm:max-w-md sm:grid-cols-1",
        )}
      >
        {visible.map((plan) => (
          <StaggerItem key={plan.id} y={24} scale={0.96} className="h-full">
            <PlanCard plan={plan} />
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  );
}
