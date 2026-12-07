/**
 * Tokens de motion do site. Curvas "ease-out" para entradas (rápido no
 * início, assentando suavemente) e durações curtas para não atrasar a leitura.
 */
export const easeOutQuint = [0.23, 1, 0.32, 1] as const;
export const easeOutCubic = [0.33, 1, 0.68, 1] as const;

export const duration = {
  /** Entradas acionadas pela rolagem */
  reveal: 0.6,
  /** Entradas de elementos pequenos (chips, badges) */
  quick: 0.35,
} as const;

/** Intervalo entre itens em sequência (stagger) */
export const staggerStep = 0.08;

/**
 * Dispara a entrada assim que qualquer parte do elemento passa 10% acima da
 * borda inferior da tela. Funciona também para blocos mais altos que a tela
 * (ex.: grade de planos empilhada no celular).
 */
export const revealViewport = { once: true, amount: "some", margin: "0px 0px -10% 0px" } as const;
