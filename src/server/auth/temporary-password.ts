import { randomInt } from "node:crypto";

/**
 * Senha provisória: 14 caracteres, letras e números, sem caracteres
 * ambíguos (0/O, 1/l/I). Mostrada uma única vez para a equipe entregar; o
 * dono da conta troca no primeiro acesso.
 */
export function generateTemporaryPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  for (;;) {
    let out = "";
    for (let i = 0; i < 14; i++) out += all[randomInt(all.length)];
    if (/[A-Za-z]/.test(out) && /\d/.test(out)) return out;
  }
}
