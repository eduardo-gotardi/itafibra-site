import { randomInt } from "node:crypto";

/**
 * Protocolo legível: PREFIXO-AAAAMMDD-XXXXXX (sem caracteres ambíguos).
 * ITF = solicitação de contratação; SUP = solicitação de suporte.
 */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateProtocol(now: Date = new Date(), prefix: "ITF" | "SUP" = "ITF"): string {
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}-${date}-${suffix}`;
}
