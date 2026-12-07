import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Reveal } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { SectionHeading } from "@/components/shared/section-heading";

const faqs = [
  {
    q: "Como faço para contratar um plano?",
    a: "Escolha o plano e clique em “Contratar”. O formulário leva poucos minutos; depois do envio, nossa equipe confere os dados e entra em contato para agendar a instalação. Se preferir, fale conosco pelo telefone ou WhatsApp.",
  },
  {
    q: "Qual a diferença entre os planos com e sem fidelidade?",
    a: "Os planos com fidelidade têm um contrato de permanência e mensalidades menores. Os planos sem fidelidade não exigem permanência mínima. O prazo e as condições do contrato são informados pela equipe na contratação.",
  },
  {
    q: "Moro em sítio ou na zona rural. Vocês atendem?",
    a: "Temos um plano via rádio para sítios e propriedades rurais. A disponibilidade depende da localização, por isso é necessário consultar a equipe.",
  },
  {
    q: "Como sei se há cobertura no meu endereço?",
    a: "Entre em contato informando seu endereço completo e a equipe confirma a disponibilidade para a sua região.",
  },
  {
    q: "Como funciona o pagamento da mensalidade?",
    a: "A data de vencimento é definida na contratação. As formas de pagamento disponíveis são informadas pela equipe.",
  },
  {
    q: "Como peço suporte técnico?",
    a: "Fale com a equipe pelos telefones de atendimento. A área do cliente, com abertura e acompanhamento de chamados, está em desenvolvimento.",
  },
];

export function Faq() {
  return (
    <section id="duvidas" className="bg-white py-20 sm:py-24">
      <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <SectionHeading
          eyebrow="Perguntas frequentes"
          title="Dúvidas comuns sobre os planos."
          description="Não encontrou o que procurava? Fale com a nossa equipe."
        />
        <Reveal y={20} delay={0.1}>
          <Accordion className="border-t">
            {faqs.map((item) => (
              <AccordionItem key={item.q} value={item.q} className="border-b">
                <AccordionTrigger className="py-5 text-base font-semibold text-navy-900 hover:no-underline">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-[15px] leading-relaxed text-muted-foreground">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </Container>
    </section>
  );
}
