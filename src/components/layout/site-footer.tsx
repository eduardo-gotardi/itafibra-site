import Link from "next/link";
import { Mail, Phone } from "lucide-react";

import { Container } from "@/components/shared/container";
import { Logo } from "@/components/shared/logo";
import { mainNav, routes, siteConfig } from "@/config/site";
import { telHref } from "@/lib/contact";

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t bg-slate-50">
      <Container className="grid gap-12 py-14 md:grid-cols-12 lg:py-16">
        <div className="md:col-span-5">
          <Logo className="h-10" />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Provedor de internet com planos via fibra óptica e opção via rádio para sítios e áreas rurais.
          </p>
        </div>

        <div className="md:col-span-3">
          <h3 className="font-heading text-sm font-semibold text-navy-900">Navegação</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            {mainNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-muted-foreground transition-colors hover:text-navy-900">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href={routes.customerArea} className="text-muted-foreground transition-colors hover:text-navy-900">
                Área do cliente
              </Link>
            </li>
          </ul>
        </div>

        <div className="md:col-span-4">
          <h3 className="font-heading text-sm font-semibold text-navy-900">Contato</h3>
          <ul className="mt-4 space-y-3 text-sm">
            {siteConfig.phones.map((phone) => (
              <li key={phone.id}>
                <a
                  href={telHref(phone)}
                  className="inline-flex items-center gap-2.5 text-slate-700 transition-colors hover:text-brand-600"
                >
                  <Phone className="size-4 text-brand-600" aria-hidden />
                  {phone.display}
                </a>
              </li>
            ))}
            <li className="inline-flex items-center gap-2.5 text-slate-700">
              <Mail className="size-4 text-brand-600" aria-hidden />
              <span>
                E-mail: <span className="text-muted-foreground">{siteConfig.email ?? siteConfig.emailPlaceholder}</span>
              </span>
            </li>
          </ul>
        </div>
      </Container>

      <div className="border-t">
        <Container className="flex flex-col gap-3 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {siteConfig.name}. Todos os direitos reservados.
          </p>
          <div className="flex gap-5">
            <Link href={routes.privacy} className="hover:text-navy-900">
              Política de privacidade
            </Link>
            <Link href={routes.terms} className="hover:text-navy-900">
              Termos de uso
            </Link>
          </div>
        </Container>
      </div>
    </footer>
  );
}
