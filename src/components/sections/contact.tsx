import { Mail, MessageCircle, Phone } from "lucide-react";

import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { Container } from "@/components/shared/container";
import { SectionHeading } from "@/components/shared/section-heading";
import { siteConfig } from "@/config/site";
import { telHref, whatsappHref } from "@/lib/contact";

export function Contact() {
  return (
    <section id="contato" className="border-t bg-slate-50 py-20 sm:py-24">
      <Container>
        <SectionHeading
          eyebrow="Contato"
          title="Fale com a equipe ITAFIBRA."
          description="Atendimento por telefone e WhatsApp para contratação, dúvidas e suporte."
        />
        <Stagger as="ul" delay={0.1} className="mt-12 grid gap-4 md:grid-cols-3">
          {siteConfig.phones.map((phone, i) => (
            <StaggerItem as="li" key={phone.id} y={20} className="h-full">
              <div className="flex h-full flex-col rounded-lg border bg-white p-6 transition-[transform,box-shadow,border-color] duration-300 ease-(--ease-out-quint) hover:-translate-y-1 hover:border-brand-200 hover:shadow-lg hover:shadow-navy-900/[0.06]">
                <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  Telefone {i + 1}
                </span>
                <a
                  href={telHref(phone)}
                  className="mt-3 inline-flex items-center gap-2.5 font-heading text-xl font-semibold text-navy-900 hover:text-brand-600"
                >
                  <Phone className="size-5 text-brand-600" aria-hidden />
                  {phone.display}
                </a>
                <a
                  href={whatsappHref(phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-medium text-brand-600 hover:text-brand-800"
                >
                  <MessageCircle className="size-4" aria-hidden />
                  Abrir conversa no WhatsApp
                </a>
              </div>
            </StaggerItem>
          ))}
          <StaggerItem as="li" y={20} className="flex h-full flex-col rounded-lg border border-dashed bg-white/60 p-6">
            <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">E-mail</span>
            <span className="mt-3 inline-flex items-center gap-2.5 font-heading text-xl font-semibold text-slate-400">
              <Mail className="size-5" aria-hidden />
              {siteConfig.email ?? siteConfig.emailPlaceholder}
            </span>
          </StaggerItem>
        </Stagger>
      </Container>
    </section>
  );
}
