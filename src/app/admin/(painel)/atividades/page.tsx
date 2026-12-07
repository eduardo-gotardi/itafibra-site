import type { Metadata } from "next";
import Link from "next/link";

import { auditActionLabels } from "@/features/admin/audit";
import { describeAudit } from "@/features/admin/components/history";
import { DataTable, PageHeader } from "@/features/admin/components/ui";
import { listAudit, type AuditItem } from "@/features/admin/data";
import { requireStaff } from "@/features/admin/session";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Atividades" };

/** Link para o registro afetado, quando faz sentido abrir. */
function targetLink(item: AuditItem): { href: string; label: string } | null {
  if (!item.targetId) return null;
  switch (item.targetType) {
    case "service_request":
      return item.targetLabel ? { href: `/admin/contratacoes/${item.targetLabel}`, label: item.targetLabel } : null;
    case "customer":
      return { href: `/admin/clientes/${item.targetId}`, label: "Ficha do cliente" };
    case "subscription": {
      const customerId = typeof item.details.customerId === "string" ? item.details.customerId : null;
      return customerId ? { href: `/admin/clientes/${customerId}`, label: "Ficha do cliente" } : null;
    }
    case "plan":
      return { href: `/admin/planos/${item.targetId}`, label: item.targetLabel ?? "Plano" };
    case "staff":
      return { href: "/admin/funcionarios", label: item.targetLabel ?? "Funcionário" };
    default:
      return null;
  }
}

export default async function AdminAuditPage() {
  await requireStaff({ permission: "audit.view" });
  const items = await listAudit(200);

  return (
    <>
      <PageHeader title="Atividades" description="O que a equipe fez no painel (últimas 200 ações). Só administradores veem esta página." />
      <DataTable head={["Quando", "Quem", "Ação", "Registro"]} empty={items.length === 0 && "Nenhuma ação registrada ainda."}>
        {items.map((item) => {
          const link = targetLink(item);
          const extra = describeAudit(item);
          return (
            <tr key={item.id} className="align-top">
              <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatDateTime(item.createdAt)}</td>
              <td className="px-4 py-3 font-medium text-navy-900">{item.actorName}</td>
              <td className="px-4 py-3">
                {auditActionLabels[item.action] ?? item.action}
                {extra ? <span className="block text-xs text-muted-foreground">{extra}</span> : null}
              </td>
              <td className="px-4 py-3">
                {link ? (
                  <Link href={link.href} className="text-brand-700 hover:underline">
                    {link.label}
                  </Link>
                ) : (
                  "—"
                )}
              </td>
            </tr>
          );
        })}
      </DataTable>
    </>
  );
}
