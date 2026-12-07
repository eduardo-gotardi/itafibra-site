/**
 * Validadores de dados brasileiros. Funções puras, sem dependências,
 * usadas no cliente (feedback imediato) e no servidor (fonte da verdade).
 *
 * Importante: a validação de CPF confere apenas a estrutura e os dígitos
 * verificadores. Ela NÃO confirma que o CPF existe na Receita Federal nem
 * que pertence a quem preencheu o formulário.
 */

export const onlyDigits = (value: string): string => value.replace(/\D/g, "");

/* ------------------------------- CPF ------------------------------- */

export function isValidCpf(value: string): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // 000.000.000-00, 111..., etc.

  const digits = cpf.split("").map(Number);
  const checkDigit = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += digits[i] * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  return checkDigit(9) === digits[9] && checkDigit(10) === digits[10];
}

export function formatCpf(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

/* ----------------------------- Telefone ---------------------------- */

/** DDDs em uso no Brasil (plano de numeração da Anatel). */
export const VALID_DDDS: ReadonlySet<number> = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48,
  49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export type PhoneCheck = { ok: true } | { ok: false; reason: "length" | "ddd" | "mobile" | "landline" };

/** Aceita celular (DDD + 9 + 8 dígitos) ou fixo (DDD + 8 dígitos iniciando em 2–5). */
export function checkPhone(value: string): PhoneCheck {
  const phone = onlyDigits(value);
  if (phone.length !== 10 && phone.length !== 11) return { ok: false, reason: "length" };
  if (!VALID_DDDS.has(Number(phone.slice(0, 2)))) return { ok: false, reason: "ddd" };
  if (phone.length === 11 && phone[2] !== "9") return { ok: false, reason: "mobile" };
  if (phone.length === 10 && !/[2-5]/.test(phone[2])) return { ok: false, reason: "landline" };
  return { ok: true };
}

export function formatPhone(value: string): string {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/* ------------------------------- CEP ------------------------------- */

export function isValidCep(value: string): boolean {
  const cep = onlyDigits(value);
  return cep.length === 8 && cep !== "00000000";
}

export function formatCep(value: string): string {
  const d = onlyDigits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/* ------------------------------- RG -------------------------------- */

/** O formato do RG varia por estado: aceitamos 5 a 14 dígitos, com "X" opcional no final. */
export function normalizeRg(value: string): string {
  return value.toUpperCase().replace(/[^0-9X]/g, "");
}

export function isValidRg(value: string): boolean {
  return /^\d{4,13}[\dX]$/.test(normalizeRg(value));
}

/* ------------------------- Data de nascimento ---------------------- */

export type CalendarDate = { year: number; month: number; day: number };

/** Lê "DD/MM/AAAA" por componentes (sem `new Date(string)`, que aplica fuso UTC). */
export function parseBrDate(value: string): CalendarDate | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1) return null;
  const daysInMonth = new Date(year, month, 0).getDate(); // dia 0 do mês seguinte = último dia
  if (day > daysInMonth) return null; // rejeita 31/02, 29/02 fora de bissexto etc.
  return { year, month, day };
}

export function ageOn(birth: CalendarDate, today: CalendarDate): number {
  let age = today.year - birth.year;
  if (today.month < birth.month || (today.month === birth.month && today.day < birth.day)) age--;
  return age;
}

export function todayCalendarDate(now: Date = new Date()): CalendarDate {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

export type BirthDateCheck = { ok: true; iso: string } | { ok: false; reason: "format" | "future" | "underage" | "too-old" };

export function checkBirthDate(value: string, minAge: number, today: CalendarDate = todayCalendarDate()): BirthDateCheck {
  const birth = parseBrDate(value);
  if (!birth) return { ok: false, reason: "format" };
  const age = ageOn(birth, today);
  if (age < 0) return { ok: false, reason: "future" };
  if (age < minAge) return { ok: false, reason: "underage" };
  if (age > 120) return { ok: false, reason: "too-old" };
  const pad = (n: number) => String(n).padStart(2, "0");
  return { ok: true, iso: `${birth.year}-${pad(birth.month)}-${pad(birth.day)}` };
}

export function formatBrDate(value: string): string {
  const d = onlyDigits(value).slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/* ------------------------------ Nome ------------------------------- */

export function isValidFullName(value: string): boolean {
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 5 || name.length > 120) return false;
  if (!/^[\p{L}][\p{L}'. -]*$/u.test(name)) return false;
  return name.split(" ").filter((part) => part.length >= 2).length >= 2;
}

/* ------------------------------ Wi-Fi ------------------------------ */

/** Caracteres ASCII imprimíveis: compatíveis com qualquer roteador. */
const PRINTABLE_ASCII = /^[\x20-\x7E]+$/;

export type SsidCheck = { ok: true } | { ok: false; reason: "length" | "charset" | "spaces" };

export function checkSsid(value: string): SsidCheck {
  if (value.length < 2 || value.length > 32) return { ok: false, reason: "length" };
  if (!PRINTABLE_ASCII.test(value)) return { ok: false, reason: "charset" };
  if (value !== value.trim()) return { ok: false, reason: "spaces" };
  return { ok: true };
}

export type WifiPasswordCheck = { ok: true } | { ok: false; reason: "length" | "charset" | "weak" | "same-as-ssid" };

/**
 * WPA2/WPA3-Personal aceita 8 a 63 caracteres ASCII; o limite máximo usado
 * pela empresa é configurável (padrão 63). Exigimos letras e números.
 */
export function checkWifiPassword(value: string, ssid?: string, maxLength = 63): WifiPasswordCheck {
  if (value.length < 8 || value.length > Math.min(maxLength, 63)) return { ok: false, reason: "length" };
  if (!PRINTABLE_ASCII.test(value)) return { ok: false, reason: "charset" };
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return { ok: false, reason: "weak" };
  if (ssid && value.toLowerCase() === ssid.toLowerCase()) return { ok: false, reason: "same-as-ssid" };
  return { ok: true };
}

/* ------------------------------- UF -------------------------------- */

export const BRAZIL_STATES = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ",
  "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export type BrazilState = (typeof BRAZIL_STATES)[number];

export function isBrazilState(value: string): value is BrazilState {
  return (BRAZIL_STATES as readonly string[]).includes(value);
}
