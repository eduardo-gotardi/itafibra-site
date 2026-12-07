import { MessageCircle } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { siteConfig } from "@/config/site";
import { whatsappHref } from "@/lib/contact";
import { cn } from "@/lib/utils";

/** Bloco branco com título, usado em todas as telas da conta. */
export function Panel({
  title,
  description,
  action,
  className,
  children,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-lg border bg-white", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-navy-900">{title}</h2>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </header>
      <div className="px-5 py-5 sm:px-6">{children}</div>
    </section>
  );
}

/** Lista de rótulo/valor. */
export function InfoList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[13px] text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 font-medium break-words text-navy-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const tones = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200",
  info: "bg-brand-50 text-brand-700 ring-brand-100",
  success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  warning: "bg-amber-50 text-amber-800 ring-amber-200",
  danger: "bg-red-50 text-red-700 ring-red-200",
} as const;

export type Tone = keyof typeof tones;

export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone])}>
      {children}
    </span>
  );
}

/** Página centrada de autenticação (entrar, trocar senha, sem cadastro). */
export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-grid-light border-b bg-slate-50 py-14 sm:py-20">
      <Container className="max-w-md">
        <p className="font-mono text-xs font-medium tracking-[0.18em] text-brand-600 uppercase">{eyebrow}</p>
        <h1 className="mt-3 text-2xl font-semibold text-navy-900 sm:text-3xl">{title}</h1>
        {description ? <p className="mt-3 leading-relaxed text-muted-foreground">{description}</p> : null}
        <div className="mt-8 rounded-lg border bg-white p-6 shadow-sm sm:p-7">{children}</div>
      </Container>
    </section>
  );
}

/** Contato real pelo WhatsApp (só abre a conversa; nada é enviado sozinho). */
export function WhatsAppHelp({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {siteConfig.phones.map((phone) => (
        <a
          key={phone.id}
          href={whatsappHref(phone, message)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: "outline" }), "h-10 justify-start px-3")}
        >
          <MessageCircle aria-hidden />
          WhatsApp {phone.display}
        </a>
      ))}
    </div>
  );
}
