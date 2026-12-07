import type { LeadInput } from "@/features/leads/types";

export interface LeadRepository {
  /** Cria ou atualiza o cadastro incompleto da sessão (mesma submissionKey). */
  upsertIncomplete(input: LeadInput): Promise<void>;
  /** Marca o cadastro como concluído quando o pedido é enviado. */
  markConverted(submissionKey: string, protocol: string): Promise<void>;
}
