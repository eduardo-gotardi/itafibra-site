/**
 * Regras do processo de contratação.
 * ⚠ Valores PROVISÓRIOS (conservadores) — aguardando confirmação da ITAFIBRA.
 * Na Fase 5 poderão ser movidos para configurações do painel.
 */
export const hiringConfig = {
  /** Dias de vencimento oferecidos ao cliente — A CONFIRMAR */
  dueDays: [5, 10, 15, 20, 25] as const,
  /** Tamanho máximo da senha do Wi-Fi (mínimo é 8, exigência do padrão WPA) */
  wifiPasswordMaxLength: 16,
  /** Exemplo exibido no campo de senha do Wi-Fi */
  wifiPasswordExample: "MinhaCasa2026",
  /** Idade mínima do titular do contrato (capacidade civil plena) — A CONFIRMAR */
  minAge: 18,
  /**
   * Versão do texto de consentimento exibido no formulário. Fica gravada
   * junto com a data do aceite. Trocar quando os termos oficiais forem publicados.
   */
  consentVersion: "rascunho-2026-12",
} as const;

export type DueDay = (typeof hiringConfig.dueDays)[number];
