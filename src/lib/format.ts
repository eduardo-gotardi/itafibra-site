const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
});

/** Valores monetários são armazenados em centavos para evitar erros de ponto flutuante. */
export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** Separa reais e centavos para exibição tipográfica do preço. */
export function splitPrice(cents: number): { reais: string; centavos: string } {
  const reais = Math.floor(cents / 100).toLocaleString("pt-BR");
  const centavos = String(cents % 100).padStart(2, "0");
  return { reais, centavos };
}

/**
 * Fuso usado nas datas exibidas. A ITAFIBRA atende pelo DDD 67 (Mato Grosso
 * do Sul). Ajuste aqui se a operação mudar de fuso.
 */
export const DISPLAY_TIME_ZONE = "America/Campo_Grande";

/** "AAAA-MM-DD" (data sem hora) → "DD/MM/AAAA", sem conversão de fuso. */
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: DISPLAY_TIME_ZONE,
});

/** Timestamp ISO → "DD/MM/AAAA, HH:MM" no fuso de exibição. */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** CPF parcialmente oculto: ***.982.247-** */
export function maskCpf(cpf: string): string {
  const d = cpf.replace(/\D/g, "");
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : "***";
}

const dateOnly = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: DISPLAY_TIME_ZONE });

/** Timestamp ISO → "DD/MM/AAAA" no fuso de exibição. */
export function formatDate(iso: string): string {
  return dateOnly.format(new Date(iso));
}
