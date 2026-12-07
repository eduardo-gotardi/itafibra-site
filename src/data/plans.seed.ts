import type { Plan } from "@/types/plan";

/**
 * Planos conforme a tabela "PLANOS ITAFIBRA - MONTESE" fornecida pela
 * empresa (nomes, velocidades e preços). Plano Sítio atualizado para
 * R$ 100,00 a pedido da empresa (04/12/2026). Descrições e benefícios foram
 * redigidos de forma neutra, apenas com o que a tabela informa — sem
 * prometer condições não confirmadas (instalação, equipamentos, prazos).
 *
 * Fonte temporária: na Fase 3 estes registros migram para a tabela
 * `plans` no Supabase e passam a ser gerenciados pelo painel.
 */
export const PLANS_SOURCE_NOTE =
  "Planos e valores conforme a tabela ITAFIBRA – Montese. Condições de contrato e instalação são informadas pela equipe no momento da contratação.";

const fidelidadeBenefits = (mbps: number) => [
  `Velocidade de ${mbps} Mbps`,
  "Conexão via fibra óptica",
  "Plano com contrato de fidelidade",
  "Atendimento pelo WhatsApp",
];

const semFidelidadeBenefits = (mbps: number) => [
  `Velocidade de ${mbps} Mbps`,
  "Conexão via fibra óptica",
  "Sem contrato de fidelidade",
  "Atendimento pelo WhatsApp",
];

export const plansSeed: Plan[] = [
  {
    id: "plan-700-fid",
    slug: "700mb-fidelidade",
    name: "700 Mega",
    category: "fidelidade",
    speedMbps: 700,
    monthlyPriceCents: 13000,
    description: "A maior velocidade da linha, para casas com muitos dispositivos conectados ao mesmo tempo.",
    benefits: fidelidadeBenefits(700),
    featured: true,
    featuredLabel: "Maior velocidade",
    status: "disponivel",
    sortOrder: 1,
  },
  {
    id: "plan-500-fid",
    slug: "500mb-fidelidade",
    name: "500 Mega",
    category: "fidelidade",
    speedMbps: 500,
    monthlyPriceCents: 11000,
    description: "Alta velocidade para streaming, chamadas de vídeo e trabalho remoto em paralelo.",
    benefits: fidelidadeBenefits(500),
    featured: false,
    status: "disponivel",
    sortOrder: 2,
  },
  {
    id: "plan-250-fid",
    slug: "250mb-fidelidade",
    name: "250 Mega",
    category: "fidelidade",
    speedMbps: 250,
    monthlyPriceCents: 9000,
    description: "Equilíbrio entre velocidade e valor para o uso diário da família.",
    benefits: fidelidadeBenefits(250),
    featured: false,
    status: "disponivel",
    sortOrder: 3,
  },
  {
    id: "plan-120-fid",
    slug: "120mb-fidelidade",
    name: "120 Mega",
    category: "fidelidade",
    speedMbps: 120,
    monthlyPriceCents: 8000,
    description: "Para navegação, redes sociais e vídeos em poucos dispositivos.",
    benefits: fidelidadeBenefits(120),
    featured: false,
    status: "disponivel",
    sortOrder: 4,
  },
  {
    id: "plan-50-fid",
    slug: "50mb-fidelidade",
    name: "50 Mega",
    category: "fidelidade",
    speedMbps: 50,
    monthlyPriceCents: 7000,
    description: "Plano de entrada para o uso essencial da internet.",
    benefits: fidelidadeBenefits(50),
    featured: false,
    status: "disponivel",
    sortOrder: 5,
  },
  {
    id: "plan-100-sem",
    slug: "100mb-sem-fidelidade",
    name: "100 Mega",
    category: "sem-fidelidade",
    speedMbps: 100,
    monthlyPriceCents: 11000,
    description: "Para quem prefere contratar sem compromisso de permanência.",
    benefits: semFidelidadeBenefits(100),
    featured: false,
    status: "disponivel",
    sortOrder: 6,
  },
  {
    id: "plan-35-sem",
    slug: "35mb-sem-fidelidade",
    name: "35 Mega",
    category: "sem-fidelidade",
    speedMbps: 35,
    monthlyPriceCents: 9000,
    description: "Opção básica sem contrato de fidelidade.",
    benefits: semFidelidadeBenefits(35),
    featured: false,
    status: "disponivel",
    sortOrder: 7,
  },
  {
    id: "plan-sitio-radio",
    slug: "sitio-via-radio",
    name: "Sítio",
    category: "radio",
    speedMbps: null,
    monthlyPriceCents: 10000,
    description: "Internet via rádio para sítios e propriedades rurais.",
    benefits: [
      "Conexão via rádio",
      "Indicado para área rural",
      "Velocidade informada pela equipe",
      "Atendimento pelo WhatsApp",
    ],
    featured: false,
    status: "disponivel",
    sortOrder: 8,
  },
];
