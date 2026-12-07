import { Activity, Gauge, ShieldCheck, Users } from "lucide-react";

import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { SectionHeading } from "@/components/shared/section-heading";

/** Características gerais da tecnologia de fibra óptica (não são métricas da rede ITAFIBRA). */
const benefits = [
  {
    icon: ShieldCheck,
    title: "Menos interferência",
    text: "A transmissão por luz não sofre interferência eletromagnética como os cabos de cobre.",
  },
  {
    icon: Activity,
    title: "Mais estabilidade",
    text: "Sinal consistente ao longo do dia, ideal para chamadas de vídeo e aulas on-line.",
  },
  {
    icon: Gauge,
    title: "Baixa latência",
    text: "Resposta rápida para jogos on-line, videoconferências e aplicações em tempo real.",
  },
  {
    icon: Users,
    title: "Vários dispositivos",
    text: "Capacidade para TV, celulares e computadores conectados ao mesmo tempo.",
  },
];

export function FiberBenefits() {
  return (
    <section className="relative isolate overflow-hidden bg-navy-900 py-20 text-white sm:py-24">
      <div
        aria-hidden
        className="bg-grid-dark absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <Container>
        <SectionHeading
          tone="dark"
          eyebrow="Por que fibra óptica"
          title="A tecnologia que faz diferença no dia a dia."
          description="Entenda o que muda quando a internet chega até você por fibra."
        />
        <Stagger as="ul" delay={0.1} className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map(({ icon: Icon, title, text }, i) => (
            <StaggerItem as="li" key={title} y={20} className="h-full">
              <div className="group h-full rounded-lg border border-white/10 bg-white/[0.03] p-6 transition-[transform,background-color,border-color] duration-300 ease-(--ease-out-quint) hover:-translate-y-1 hover:border-white/20 hover:bg-white/[0.06]">
                <div className="flex items-center justify-between">
                  <Icon
                    className="size-6 text-signal transition-transform duration-300 ease-(--ease-out-quint) group-hover:scale-110"
                    strokeWidth={1.6}
                    aria-hidden
                  />
                  <span className="font-mono text-xs text-slate-500">0{i + 1}</span>
                </div>
                <h3 className="mt-6 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{text}</p>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}
