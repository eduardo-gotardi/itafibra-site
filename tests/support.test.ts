import assert from "node:assert/strict";
import { test } from "node:test";

import { can } from "@/features/admin/permissions";
import { supportUpdateSchema } from "@/features/admin/schemas";
import {
  allowedSupportStatuses,
  formatAge,
  normalizeReply,
  planSupportUpdate,
  supportStatusOptionLabel,
} from "@/features/admin/support-rules";

test("suporte: os dois perfis atendem chamados", () => {
  assert.equal(can("admin", "support.manage"), true);
  assert.equal(can("atendente", "support.manage"), true);
  assert.equal(can(null, "support.manage"), false);
});

test("suporte: transições permitidas", () => {
  assert.deepEqual(allowedSupportStatuses("ABERTO"), ["EM_ATENDIMENTO", "RESOLVIDO", "FECHADO"]);
  assert.deepEqual(allowedSupportStatuses("EM_ATENDIMENTO"), ["RESOLVIDO", "FECHADO"]);
  assert.deepEqual(allowedSupportStatuses("RESOLVIDO"), ["EM_ATENDIMENTO", "FECHADO"]);
  assert.deepEqual(allowedSupportStatuses("FECHADO"), ["EM_ATENDIMENTO"]);
  // "Aguardando cliente" nunca é oferecido: o cliente responde pelo WhatsApp
  for (const from of ["ABERTO", "EM_ATENDIMENTO", "AGUARDANDO_CLIENTE", "RESOLVIDO", "FECHADO"] as const) {
    assert.equal(allowedSupportStatuses(from).includes("AGUARDANDO_CLIENTE"), false);
    assert.equal(allowedSupportStatuses(from).includes("ABERTO"), false);
  }
  assert.equal(supportStatusOptionLabel("FECHADO", "EM_ATENDIMENTO"), "Reabrir (em atendimento)");
  assert.equal(supportStatusOptionLabel("ABERTO", "EM_ATENDIMENTO"), "Em atendimento");
});

test("suporte: plano de atualização", () => {
  const current = { status: "ABERTO" as const, reply: null };

  const onlyStatus = planSupportUpdate(current, { status: "EM_ATENDIMENTO", reply: "" });
  assert.deepEqual(onlyStatus, { ok: true, statusChanged: true, replyChanged: false, next: { status: "EM_ATENDIMENTO", reply: null } });

  const onlyReply = planSupportUpdate(current, { status: "ABERTO", reply: "  Técnico amanhã à tarde.  " });
  assert.deepEqual(onlyReply, { ok: true, statusChanged: false, replyChanged: true, next: { status: "ABERTO", reply: "Técnico amanhã à tarde." } });

  assert.equal(planSupportUpdate(current, { status: "ABERTO", reply: "   " }).ok, false); // nada mudou
  assert.equal(planSupportUpdate(current, { status: "AGUARDANDO_CLIENTE", reply: "" }).ok, false);
  assert.equal(planSupportUpdate({ status: "FECHADO", reply: null }, { status: "RESOLVIDO", reply: "" }).ok, false);
  assert.equal(planSupportUpdate(current, { status: "ABERTO", reply: "x".repeat(1001) }).ok, false);

  // Apagar a resposta existente conta como mudança
  const removed = planSupportUpdate({ status: "RESOLVIDO", reply: "Ok" }, { status: "RESOLVIDO", reply: "" });
  assert.deepEqual(removed, { ok: true, statusChanged: false, replyChanged: true, next: { status: "RESOLVIDO", reply: null } });
});

test("suporte: normalização da resposta", () => {
  assert.equal(normalizeReply(null), null);
  assert.equal(normalizeReply(" \r\n "), null);
  assert.equal(normalizeReply("Linha 1  \r\n\r\n\r\n\r\nLinha 2"), "Linha 1\n\nLinha 2");
});

test("suporte: schema do formulário", () => {
  const ok = supportUpdateSchema.safeParse({
    id: "7b1d6c43-5f0e-4f7a-9a52-2c4f0e8b9d10",
    updatedAt: "2026-12-06T22:00:00.123456+00:00",
    status: "RESOLVIDO",
    reply: "Resolvido na visita.",
  });
  assert.equal(ok.success, true);
  assert.equal(supportUpdateSchema.safeParse({ id: "x", updatedAt: "y", status: "RESOLVIDO", reply: "" }).success, false);
  assert.equal(
    supportUpdateSchema.safeParse({ id: "7b1d6c43-5f0e-4f7a-9a52-2c4f0e8b9d10", updatedAt: "2026-12-06T22:00:00Z", status: "HACK", reply: "" }).success,
    false,
  );
});

test("suporte: tempo desde a abertura", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  assert.equal(formatAge("2026-12-06T11:59:30Z", now), "agora");
  assert.equal(formatAge("2026-12-06T11:55:00Z", now), "há 5 min");
  assert.equal(formatAge("2026-12-06T09:00:00Z", now), "há 3 h");
  assert.equal(formatAge("2026-12-05T11:00:00Z", now), "há 1 dia");
  assert.equal(formatAge("2026-12-01T12:00:00Z", now), "há 5 dias");
  assert.equal(formatAge("data inválida", now), "agora");
});
