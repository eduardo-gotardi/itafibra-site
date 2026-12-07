/**
 * Modelo de plano. Espelha a futura tabela `plans` (Fase 3), para que a
 * troca da fonte de dados (seed -> Supabase) não exija mudanças na UI.
 */

export type PlanCategory = "fidelidade" | "sem-fidelidade" | "radio";

export type PlanStatus = "disponivel" | "indisponivel" | "sob-consulta";

export type Plan = {
  id: string;
  slug: string;
  name: string;
  category: PlanCategory;
  /** Velocidade em Mbps. `null` quando não informada oficialmente. */
  speedMbps: number | null;
  /** Mensalidade em centavos */
  monthlyPriceCents: number;
  description: string;
  benefits: string[];
  featured: boolean;
  /** Rótulo opcional do destaque (ex.: "Maior velocidade") */
  featuredLabel?: string;
  status: PlanStatus;
  sortOrder: number;
};

export const planCategoryLabels: Record<PlanCategory, string> = {
  fidelidade: "Com fidelidade",
  "sem-fidelidade": "Sem fidelidade",
  radio: "Sítio · via rádio",
};

export const planStatusLabels: Record<PlanStatus, string> = {
  disponivel: "Disponível",
  indisponivel: "Indisponível",
  "sob-consulta": "Sob consulta",
};
