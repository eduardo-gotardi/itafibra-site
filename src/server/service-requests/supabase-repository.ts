import "server-only";

import type { NewServiceRequest, ServiceRequest } from "@/features/hiring/types";
import { getAdminClient } from "@/server/supabase/admin-client";

import type { CreateResult, ServiceRequestRepository } from "./repository";
import { toServiceRequest, toServiceRequestRow, type ServiceRequestRow } from "./row-mapping";

const OPEN = ["PENDENTE", "EM_ANALISE", "CORRECAO_SOLICITADA"] as const;

/**
 * Adaptador Supabase. A atomicidade vem das restrições do banco:
 * - `submission_key` único (mesma sessão do formulário);
 * - índice parcial único por CPF para pedidos em aberto.
 * Em caso de corrida, o erro 23505 é resolvido consultando qual restrição disparou.
 */
export class SupabaseServiceRequestRepository implements ServiceRequestRepository {
  async createIfAbsent(input: NewServiceRequest): Promise<CreateResult> {
    const db = getAdminClient();

    const bySubmission = await this.findBySubmission(input.submissionKey);
    if (bySubmission) return { status: "same-submission", record: bySubmission };

    if (await this.hasOpenForCpf(input.applicant.cpf)) return { status: "open-request-exists" };

    const { data, error } = await db.from("service_requests").insert(toServiceRequestRow(input)).select("*").single();

    if (!error && data) return { status: "created", record: toServiceRequest(data as ServiceRequestRow) };

    if (error?.code !== "23505") throw new Error(`insert service_requests: ${error?.code ?? "unknown"}`);

    // Corrida: outra gravação ganhou. Descobre qual restrição disparou.
    const existing = await this.findBySubmission(input.submissionKey);
    if (existing) return { status: "same-submission", record: existing };
    return { status: "open-request-exists" };
  }

  private async findBySubmission(submissionKey: string): Promise<ServiceRequest | null> {
    const { data, error } = await getAdminClient()
      .from("service_requests")
      .select("*")
      .eq("submission_key", submissionKey)
      .maybeSingle();
    if (error) throw new Error(`select service_requests: ${error.code ?? "unknown"}`);
    return data ? toServiceRequest(data as ServiceRequestRow) : null;
  }

  private async hasOpenForCpf(cpf: string): Promise<boolean> {
    const { count, error } = await getAdminClient()
      .from("service_requests")
      .select("id", { count: "exact", head: true })
      .eq("cpf", cpf)
      .in("status", [...OPEN]);
    if (error) throw new Error(`count service_requests: ${error.code ?? "unknown"}`);
    return (count ?? 0) > 0;
  }
}
