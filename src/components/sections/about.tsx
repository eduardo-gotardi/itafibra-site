import { Cable, FileCheck2, MessageCircle, Trees } from "lucide-react";

import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { SectionHeading } from "@/components/shared/section-heading";

/**
 * Diferenciais derivados apenas de fatos já fornecidos pela empresa
 * (tabela de planos e canais de atendimento). O texto institucional
 * oficial (história, missão, etc.) deve substituir a descrição quando
 * for enviado pela direção.
 */
const differentials = [
  {
    icon: Cable,
    title: "Fibra óptica",
    text: "Planos residenciais entregues por rede de fibra óptica, com várias faixas de velocidade.",
  },
  {
    icon: FileCheck2,
    title: "Com ou sem fidelidade",
    text: "Você escolhe o formato de contrato que faz mais sentido para a sua rotina.",
  },
  {
    icon: Trees,
    title: "Internet no sítio",
    text: "Plano via rádio pensado para propriedades rurais, fora do alcance da rede urbana.",
  },
  {
    icon: MessageCircle,
    title: "Atendimento direto",
    text: "Fale com a equipe pelo telefone ou WhatsApp, sem intermediários.",
  },
];

export function About() {
  return (
    <section id="sobre" className="border-b bg-white py-20 sm:py-24">
      <Container className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <SectionHeading
          eyebrow="Sobre nós"
          title="Internet com planos claros e atendimento direto."
          description="A ITAFIBRA leva internet para residências da cidade e para a zona rural, com opções para cada perfil de uso e contato direto com a equipe."
        />

        <Reveal
          as="ul"
          y={24}
          delay={0.1}
          className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2"
        >
          {differentials.map(({ icon: Icon, title, text }) => (
            <li key={title} className="group bg-white p-6 transition-colors duration-300 hover:bg-slate-50/70 sm:p-7">
              <span className="flex size-10 items-center justify-center rounded-md bg-brand-50 text-brand-700 transition-[transform,background-color,color] duration-300 ease-(--ease-out-quint) group-hover:-translate-y-0.5 group-hover:bg-brand-600 group-hover:text-white">
                <Icon className="size-5" strokeWidth={1.8} aria-hidden />
              </span>
              <h3 className="mt-5 text-base font-semibold text-navy-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}
