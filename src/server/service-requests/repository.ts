import type { NewServiceRequest, ServiceRequest } from "@/features/hiring/types";

export type CreateResult =
  | { status: "created"; record: ServiceRequest }
  /** Mesma chave de idempotência já registrada: devolve o registro existente */
  | { status: "same-submission"; record: ServiceRequest }
  /** Já existe pedido em aberto para o mesmo CPF */
  | { status: "open-request-exists" };

/**
 * Contrato da camada de gravação de solicitações. Hoje há um adaptador
 * provisório em arquivo local; na Fase 3 entra o adaptador Supabase
 * (tabela `service_requests`, com índice único em `submission_key` e
 * índice parcial para pedidos em aberto por CPF).
 */
export interface ServiceRequestRepository {
  /** Verifica duplicidade e grava de forma atômica. */
  createIfAbsent(input: NewServiceRequest): Promise<CreateResult>;
}
