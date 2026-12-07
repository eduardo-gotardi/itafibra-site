import "server-only";

/**
 * Limitador simples em memória (janela deslizante por chave).
 * ⚠ Provisório: vale por instância do servidor. Na Fase 3/9 trocar por um
 * limitador persistente (ex.: tabela no Postgres ou Redis).
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): { allowed: boolean } {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return { allowed: false };
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return { allowed: true };
}
