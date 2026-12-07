/**
 * Configuração central do site institucional.
 * Contatos e navegação ficam aqui para serem reutilizados por
 * header, footer, páginas e (nas próximas fases) botões de WhatsApp.
 * Não inserir aqui dados não confirmados pela empresa.
 */

export type ContactPhone = {
  id: string;
  /** Número exibido para o visitante */
  display: string;
  /** Número em formato E.164 sem o "+", usado em tel: e wa.me */
  e164: string;
};

export const siteConfig = {
  name: "ITAFIBRA",
  description:
    "Provedor de internet ITAFIBRA. Conheça os planos, verifique a cobertura e fale com a nossa equipe.",
  phones: [
    { id: "principal", display: "(67) 99887-2422", e164: "5567998872422" },
    { id: "secundario", display: "(67) 99901-0665", e164: "5567999010665" },
  ] satisfies ContactPhone[],
  /** E-mail oficial ainda não definido pela empresa */
  email: null as string | null,
  emailPlaceholder: "Em breve",
} as const;

export type NavItem = { label: string; href: string };

export const mainNav: NavItem[] = [
  { label: "Início", href: "/#inicio" },
  { label: "Planos", href: "/#planos" },
  { label: "Cobertura", href: "/#cobertura" },
  { label: "Sobre nós", href: "/#sobre" },
  { label: "Contato", href: "/#contato" },
];

export const routes = {
  hire: "/contratar",
  customerArea: "/area-do-cliente",
  privacy: "/politica-de-privacidade",
  terms: "/termos-de-uso",
} as const;
