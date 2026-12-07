import type { Metadata } from "next";
import Link from "next/link";

import { DataTable, PageHeader, SearchForm, TabLinks } from "@/features/admin/components/ui";
import { emptySearchMessage, parseSearch } from "@/features/admin/rules";
import { requireStaff } from "@/features/admin/session";
import { countSupport, listSupport, staffNames } from "@/features/admin/support-data";
import {
  CLOSED_SUPPORT_STATUSES,
  formatAge,
  OPEN_SUPPORT_STATUSES,
  staffSupportStatusLabels,
  staffSupportTone,
} from "@/features/admin/support-rules";
import { StatusBadge } from "@/features/customer-area/components/ui";
import type { SupportStatus } from "@/features/customer-area/data";
import { supportCategoryLabels } from "@/features/customer-area/schemas";
import { formatDateTime } from "@/lib/format";
import { formatPhone } from "@/lib/validation/br";

export const metadata: Metadata = { title: "Suporte" };

const TABS: { key: string; label: string; statuses?: readonly SupportStatus[] }[] = [
  { key: "abertos", label: "Em aberto", statuses: OPEN_SUPPORT_STATUSES },
  { key: "novos", label: "Novos", statuses: ["ABERTO"] },
  { key: "resolvidos", label: "Resolvidos e encerrados", statuses: CLOSED_SUPPORT_STATUSES },
  { key: "todos", label: "Todos" },
];

type Props = { searchParams: Promise<{ aba?: string; q?: string }> };

export default async function AdminSupportPage({ searchParams }: Props) {
  const ctx = await requireStaff({ permission: "support.manage" });
  const { aba = "abertos", q } = await searchParams;
  const tab = TABS.find((t) => t.key === aba) ?? TABS[0];
  const search = parseSearch(q);

  const [rows, openCount, newCount] = await Promise.all([
    listSupport(ctx, { statuses: tab.statuses, search }),
    countSupport(ctx, OPEN_SUPPORT_STATUSES),
    countSupport(ctx, ["ABERTO"]),
  ]);
  const names = await staffNames(rows.map((r) => r.handledBy));
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Suporte"
        description="Solicitações abertas pelos clientes na Área do cliente. A conversa acontece pelo WhatsApp; aqui a equipe acompanha a situação."
      />
      <TabLinks
        current={tab.key}
        tabs={TABS.map((t) => ({
          key: t.key,
          label: t.label,
          href: `/admin/suporte?aba=${t.key}`,
          count: t.key === "abertos" ? openCount : t.key === "novos" ? newCount : undefined,
        }))}
      />
      <SearchForm
        action="/admin/suporte"
        defaultValue={q}
        placeholder="Protocolo SUP-…, nome, CPF, telefone ou e-mail"
        hidden={{ aba: tab.key }}
      />
      <DataTable
        head={["Protocolo", "Cliente", "Assunto", "Aberto", "Situação", "Responsável"]}
        empty={rows.length === 0 && emptySearchMessage(search, "Nenhum chamado aqui.")}
      >
        {rows.map((r) => (
          <tr key={r.id} className="align-top hover:bg-slate-50">
            <td className="px-4 py-3 font-mono text-[13px] whitespace-nowrap">
              <Link href={`/admin/suporte/${r.protocol}`} className="text-brand-700 hover:underline">
                {r.protocol}
              </Link>
            </td>
            <td className="px-4 py-3">
              {r.customer ? (
                <>
                  <span className="font-medium text-navy-900">{r.customer.fullName}</span>
                  <span className="block text-xs text-muted-foreground">{formatPhone(r.customer.phone)}</span>
                </>
              ) : (
                "—"
              )}
            </td>
            <td className="px-4 py-3">
              <span className="text-navy-900">{r.subject}</span>
              <span className="block text-xs text-muted-foreground">
                {supportCategoryLabels[r.category]}
                {r.hasReply ? " · respondido" : ""}
              </span>
            </td>
            <td className="px-4 py-3 whitespace-nowrap" title={formatDateTime(r.createdAt)}>
              {formatAge(r.createdAt, now)}
            </td>
            <td className="px-4 py-3">
              <StatusBadge tone={staffSupportTone[r.status]}>{staffSupportStatusLabels[r.status]}</StatusBadge>
            </td>
            <td className="px-4 py-3 text-slate-600">{r.handledBy ? (names.get(r.handledBy) ?? "—") : "—"}</td>
          </tr>
        ))}
      </DataTable>
      {rows.length >= 50 ? (
        <p className="mt-3 text-xs text-muted-foreground">Mostrando os 50 mais recentes. Use a busca para encontrar outros.</p>
      ) : null}
    </>
  );
}
