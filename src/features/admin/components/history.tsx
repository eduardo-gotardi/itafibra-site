import { formatDateTime } from "@/lib/format";

import { auditActionLabels } from "../audit";
import type { AuditItem } from "../data";
import type { SupportStatus } from "@/features/customer-area/data";

import { customerFieldLabels, leadStatusLabels, requestStatusLabels } from "../rules";
import { staffSupportStatusLabels } from "../support-rules";
import { staffRoleLabels, type StaffRole } from "../permissions";

const subscriptionStatusText: Record<string, string> = {
  AGUARDANDO_INSTALACAO: "aguardando instalação",
  ATIVA: "ativa",
  SUSPENSA: "suspensa",
  CANCELADA: "cancelada",
};

const planFieldLabels: Record<string, string> = {
  name: "nome",
  category: "categoria",
  speed_mbps: "velocidade",
  monthly_price_cents: "preço",
  description: "descrição",
  benefits: "benefícios",
  featured: "destaque",
  featured_label: "selo de destaque",
  status: "disponibilidade",
  sort_order: "ordem",
};

const planStatusText: Record<string, string> = {
  disponivel: "disponível",
  "sob-consulta": "sob consulta",
  indisponivel: "indisponível",
};

function fieldList(fields: unknown, labels: Record<string, string>): string {
  if (!Array.isArray(fields) || fields.length === 0) return "";
  return `Campos: ${(fields as string[]).map((f) => labels[f] ?? f).join(", ")}`;
}

function brl(cents: unknown): string {
  return typeof cents === "number" ? (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "?";
}

/** Texto curto do que mudou, a partir dos detalhes (sem dados pessoais). */
export function describeAudit(item: AuditItem): string {
  const d = item.details;
  switch (item.action) {
    case "request.decision":
      return `→ ${requestStatusLabels[d.to as keyof typeof requestStatusLabels] ?? String(d.to)}`;
    case "subscription.status":
      return `${subscriptionStatusText[String(d.from)] ?? d.from} → ${subscriptionStatusText[String(d.to)] ?? d.to}`;
    case "customer.update":
      return fieldList(d.fields, customerFieldLabels);
    case "plan.update": {
      const parts = [fieldList(d.fields, planFieldLabels) || "Sem mudanças"];
      if ("priceTo" in d) parts.push(`preço ${brl(d.priceFrom)} → ${brl(d.priceTo)}`);
      if ("statusTo" in d) parts.push(`${planStatusText[String(d.statusFrom)] ?? d.statusFrom} → ${planStatusText[String(d.statusTo)] ?? d.statusTo}`);
      return parts.join("; ");
    }
    case "staff.update": {
      const parts: string[] = [];
      if (d.roleFrom !== d.roleTo) parts.push(`perfil: ${staffRoleLabels[d.roleTo as StaffRole] ?? d.roleTo}`);
      if (d.activeFrom !== d.activeTo) parts.push(d.activeTo ? "reativado" : "desativado");
      return parts.join(" · ");
    }
    case "support.update": {
      const parts: string[] = [];
      if (d.from && d.to) {
        parts.push(
          `${staffSupportStatusLabels[d.from as SupportStatus] ?? String(d.from)} → ${staffSupportStatusLabels[d.to as SupportStatus] ?? String(d.to)}`,
        );
      }
      if (d.reply === "set") parts.push("respondeu ao cliente");
      if (d.reply === "removed") parts.push("removeu a resposta");
      return parts.join(" · ");
    }
    case "customer.import-sgp":
      return typeof d.contractId === "number" ? `contrato ${d.contractId}${d.existingCustomer ? " · cliente já existia" : ""}` : "";
    case "subscription.sgp-link":
    case "subscription.sgp-unlink":
      return typeof d.contractId === "number" ? `contrato ${d.contractId}` : "";
    case "subscription.sgp-send": {
      const label = d.result === "enviado" ? "contrato criado" : d.result === "pendente" ? "pendente de conferência" : "não enviado";
      return typeof d.contractId === "number" ? `${label} · contrato ${d.contractId}` : label;
    }
    case "plan.sgp-link":
      return typeof d.sgpPlanId === "number" ? `plano ${d.sgpPlanId} do SGP` : "ligação removida";
    case "lead.status":
      return `→ ${leadStatusLabels[d.to as keyof typeof leadStatusLabels] ?? String(d.to)}`;
    case "staff.create":
      return staffRoleLabels[d.role as StaffRole] ?? "";
    default:
      return "";
  }
}

export function HistoryList({ items, empty = "Nenhuma ação registrada." }: { items: AuditItem[]; empty?: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="space-y-3">
      {items.map((item) => {
        const extra = describeAudit(item);
        return (
          <li key={item.id} className="text-sm">
            <p className="text-navy-900">
              <span className="font-medium">{item.actorName}</span> · {auditActionLabels[item.action] ?? item.action}
              {extra ? <span className="text-muted-foreground"> ({extra})</span> : null}
            </p>
            <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
          </li>
        );
      })}
    </ol>
  );
}

