import { randomUUID } from "node:crypto";

import type { Lead, LeadInput } from "@/features/leads/types";
import { JsonFileStore } from "@/server/storage/json-file-store";

import type { LeadRepository } from "./repository";

/** ⚠ ADAPTADOR PROVISÓRIO — demonstração local até a Fase 3. */
export class LocalFileLeadRepository implements LeadRepository {
  private readonly store: JsonFileStore<Lead>;

  constructor(filePath: string) {
    this.store = new JsonFileStore<Lead>(filePath);
  }

  upsertIncomplete(input: LeadInput): Promise<void> {
    return this.store.transaction((records) => {
      const now = new Date().toISOString();
      const index = records.findIndex((l) => l.submissionKey === input.submissionKey);
      if (index >= 0) {
        const current = records[index];
        if (current.status !== "INCOMPLETO") return { result: undefined }; // já concluído: não regride
        const next = [...records];
        next[index] = { ...current, ...input, updatedAt: now };
        return { records: next, result: undefined };
      }
      const lead: Lead = {
        ...input,
        id: randomUUID(),
        source: "contratacao",
        status: "INCOMPLETO",
        protocol: null,
        createdAt: now,
        updatedAt: now,
      };
      return { records: [...records, lead], result: undefined };
    });
  }

  markConverted(submissionKey: string, protocol: string): Promise<void> {
    return this.store.transaction((records) => {
      const index = records.findIndex((l) => l.submissionKey === submissionKey);
      if (index < 0) return { result: undefined };
      const next = [...records];
      next[index] = { ...next[index], status: "CONVERTIDO", protocol, updatedAt: new Date().toISOString() };
      return { records: next, result: undefined };
    });
  }
}
