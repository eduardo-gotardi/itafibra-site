import Link from "next/link";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { siteConfig } from "@/config/site";
import { telHref, whatsappHref } from "@/lib/contact";
import { cn } from "@/lib/utils";

type Props = {
  eyebrow: string;
  title: string;
  description: string;
  whatsappMessage?: string;
  children?: React.ReactNode;
};

/** Página honesta para funcionalidades das próximas fases: informa o status e oferece contato real. */
export function ComingSoon({ eyebrow, title, description, whatsappMessage, children }: Props) {
  return (
    <section className="bg-grid-light border-b bg-slate-50 py-20 sm:py-28">
      <Container className="max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-navy-900">
          <ArrowLeft className="size-4" aria-hidden />
          Voltar ao início
        </Link>
        <p className="mt-8 font-mono text-xs font-medium uppercase tracking-[0.18em] text-brand-600">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-semibold text-navy-900 sm:text-4xl">{title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{description}</p>
        {children}
        <div className="mt-10 rounded-lg border bg-white p-6">
          <p className="text-sm font-medium text-navy-900">Enquanto isso, fale com a nossa equipe:</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {siteConfig.phones.map((phone) => (
              <a
                key={phone.id}
                href={whatsappHref(phone, whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}
              >
                <MessageCircle aria-hidden />
                WhatsApp {phone.display}
              </a>
            ))}
            <a
              href={telHref(siteConfig.phones[0])}
              className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-4 text-slate-700")}
            >
              <Phone aria-hidden />
              Ligar
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
