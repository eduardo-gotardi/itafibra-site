import assert from "node:assert/strict";
import { test } from "node:test";

import {
  checkBirthDate,
  checkPhone,
  checkSsid,
  checkWifiPassword,
  formatCpf,
  formatPhone,
  isValidCep,
  isValidCpf,
  isValidFullName,
  isValidRg,
  parseBrDate,
} from "../src/lib/validation/br.ts";

/** Gera um CPF válido a partir de 9 dígitos base (algoritmo oficial). */
function makeCpf(base: string): string {
  const d = base.split("").map(Number);
  const dv = (len: number) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += d[i] * (len + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  d.push(dv(9));
  d.push(dv(10));
  return d.join("");
}

test("CPF: aceita CPFs gerados com dígitos corretos, com ou sem máscara", () => {
  for (const base of ["123456789", "987654321", "000000001", "529982247", "111444777"]) {
    const cpf = makeCpf(base);
    assert.equal(isValidCpf(cpf), true, cpf);
    assert.equal(isValidCpf(formatCpf(cpf)), true, formatCpf(cpf));
  }
});

test("CPF: rejeita dígito verificador errado, sequências repetidas e tamanho inválido", () => {
  const cpf = makeCpf("123456789");
  const wrong = cpf.slice(0, 10) + String((Number(cpf[10]) + 1) % 10);
  assert.equal(isValidCpf(wrong), false);
  for (let n = 0; n <= 9; n++) assert.equal(isValidCpf(String(n).repeat(11)), false);
  assert.equal(isValidCpf("1234567890"), false);
  assert.equal(isValidCpf(""), false);
});

test("Telefone: valida DDD, celular e fixo", () => {
  assert.deepEqual(checkPhone("(67) 99887-2422"), { ok: true });
  assert.deepEqual(checkPhone("6733334444"), { ok: true });
  assert.deepEqual(checkPhone("(20) 99887-2422"), { ok: false, reason: "ddd" });
  assert.deepEqual(checkPhone("(67) 89887-2422"), { ok: false, reason: "mobile" });
  assert.deepEqual(checkPhone("6793334444"), { ok: false, reason: "landline" });
  assert.deepEqual(checkPhone("679988"), { ok: false, reason: "length" });
  assert.equal(formatPhone("67998872422"), "(67) 99887-2422");
});

test("CEP: 8 dígitos e diferente de zeros", () => {
  assert.equal(isValidCep("79800-000"), true);
  assert.equal(isValidCep("00000-000"), false);
  assert.equal(isValidCep("7980000"), false);
});

test("Data de nascimento: por componentes, sem desvio de fuso", () => {
  const today = { year: 2026, month: 12, day: 4 };
  assert.deepEqual(parseBrDate("29/02/2024"), { year: 2024, month: 2, day: 29 });
  assert.equal(parseBrDate("29/02/2023"), null);
  assert.equal(parseBrDate("31/04/2000"), null);
  assert.equal(parseBrDate("2000-01-01"), null);
  assert.deepEqual(checkBirthDate("04/12/2008", 18, today), { ok: true, iso: "2008-12-04" });
  assert.deepEqual(checkBirthDate("05/12/2008", 18, today), { ok: false, reason: "underage" });
  assert.deepEqual(checkBirthDate("05/12/2026", 18, today), { ok: false, reason: "future" });
  assert.deepEqual(checkBirthDate("01/01/1890", 18, today), { ok: false, reason: "too-old" });
});

test("RG e nome completo", () => {
  assert.equal(isValidRg("12.345.678-9"), true);
  assert.equal(isValidRg("1234567-X"), true);
  assert.equal(isValidRg("12"), false);
  assert.equal(isValidFullName("Maria da Silva"), true);
  assert.equal(isValidFullName("Maria"), false);
  assert.equal(isValidFullName("João 123"), false);
});

test("Wi-Fi: SSID e senha no padrão WPA", () => {
  assert.deepEqual(checkSsid("Casa Silva"), { ok: true });
  assert.deepEqual(checkSsid(" Casa"), { ok: false, reason: "spaces" });
  assert.deepEqual(checkSsid("Café"), { ok: false, reason: "charset" });
  assert.deepEqual(checkWifiPassword("senha2026"), { ok: true });
  assert.deepEqual(checkWifiPassword("curta1"), { ok: false, reason: "length" });
  assert.deepEqual(checkWifiPassword("somenteletras"), { ok: false, reason: "weak" });
  assert.deepEqual(checkWifiPassword("CasaSilva1", "casasilva1"), { ok: false, reason: "same-as-ssid" });
  // limite configurável (empresa usa 16)
  assert.deepEqual(checkWifiPassword("senha12345678901", undefined, 16), { ok: true });
  assert.deepEqual(checkWifiPassword("senha123456789012", undefined, 16), { ok: false, reason: "length" });
});
