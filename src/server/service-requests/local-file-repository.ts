import { randomUUID } from "node:crypto";

import { OPEN_STATUSES, type NewServiceRequest, type ServiceRequest } from "@/features/hiring/types";
import { JsonFileStore } from "@/server/storage/json-file-store";

import type { CreateResult, ServiceRequestRepository } from "./repository";

/**
 * ⚠ ADAPTADOR PROVISÓRIO — apenas para demonstração local até a Fase 3.
 * Grava em um arquivo JSON fora do controle de versão (.data/ está no
 * .gitignore). Não usar em produção: sem controle de acesso, sem backup,
 * e não funciona em hospedagens com sistema de arquivos somente leitura.
 */
export class LocalFileServiceRequestRepository implements ServiceRequestRepository {
  private readonly store: JsonFileStore<ServiceRequest>;

  constructor(filePath: string) {
    this.store = new JsonFileStore<ServiceRequest>(filePath);
  }

  createIfAbsent(input: NewServiceRequest): Promise<CreateResult> {
    return this.store.transaction<CreateResult>((records) => {
      const same = records.find((r) => r.submissionKey === input.submissionKey);
      if (same) return { result: { status: "same-submission", record: same } };

      const open = records.some((r) => r.applicant.cpf === input.applicant.cpf && OPEN_STATUSES.includes(r.status));
      if (open) return { result: { status: "open-request-exists" } };

      const now = new Date().toISOString();
      const record: ServiceRequest = { ...input, id: randomUUID(), createdAt: now, updatedAt: now };
      return { records: [...records, record], result: { status: "created", record } };
    });
  }
}
