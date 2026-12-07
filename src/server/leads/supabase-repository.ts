import "server-only";

import type { LeadInput } from "@/features/leads/types";
import { getAdminClient } from "@/server/supabase/admin-client";

import type { LeadRepository } from "./repository";

/**
 * Adaptador Supabase de cadastros incompletos. Nunca regride um cadastro que
 * já foi concluído (status diferente de INCOMPLETO).
 */
export class SupabaseLeadRepository implements LeadRepository {
  async upsertIncomplete(input: LeadInput): Promise<void> {
    const db = getAdminClient();

    // 1) Atualiza só se ainda estiver INCOMPLETO
    const { data: updated, error: updateError } = await db
      .from("leads")
      .update({
        full_name: input.fullName,
        phone: input.phone,
        plan_id: input.planId,
        notice_version: input.noticeVersion,
      })
      .eq("submission_key", input.submissionKey)
      .eq("status", "INCOMPLETO")
      .select("id");
    if (updateError) throw new Error(`update leads: ${updateError.code ?? "unknown"}`);
    if (updated && updated.length > 0) return;

    // 2) Não existe (ou já foi concluído): insere, ignorando a chave já usada
    const { error: insertError } = await db.from("leads").upsert(
      {
        submission_key: input.submissionKey,
        source: "contratacao",
        status: "INCOMPLETO",
        full_name: input.fullName,
        phone: input.phone,
        plan_id: input.planId,
        notice_version: input.noticeVersion,
      },
      { onConflict: "submission_key", ignoreDuplicates: true },
    );
    if (insertError) throw new Error(`insert leads: ${insertError.code ?? "unknown"}`);
  }

  async markConverted(submissionKey: string, protocol: string): Promise<void> {
    const { error } = await getAdminClient()
      .from("leads")
      .update({ status: "CONVERTIDO", protocol })
      .eq("submission_key", submissionKey);
    if (error) throw new Error(`update leads: ${error.code ?? "unknown"}`);
  }
}
