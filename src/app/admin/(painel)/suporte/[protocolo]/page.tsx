import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { HistoryList } from "@/features/admin/components/history";
import { SupportUpdateForm } from "@/features/admin/components/support-form";
import { PageHeader } from "@/features/admin/components/ui";
import { listTargetHistory } from "@/features/admin/data";
import { requireStaff } from "@/features/admin/session";
import { getSupport, staffNames } from "@/features/admin/support-data";
import {
  allowedSupportStatuses,
  formatAge,
  staffSupportStatusLabels,
  staffSupportTone,
} from "@/features/admin/support-rules";
import { InfoList, Panel, StatusBadge } from "@/features/customer-area/components/ui";
import { supportCategoryLabels } from "@/features/customer-area/schemas";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatPhone } from "@/lib/validation/br";

type Props = { params: Promise<{ protocolo: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { protocolo } = await params;
  return { title: `Chamado ${protocolo.toUpperCase()}` };
}

export default async function AdminSupportTicketPage({ params }: Props) {
  const ctx = await requireStaff({ permission: "support.manage" });
  const protocol = (await params).protocolo.toUpperCase();
  if (!/^SUP-\d{8}-[A-Z0-9]{6}$/.test(protocol)) notFound();

  const ticket = await getSupport(ctx, protocol);
  if (!ticket) notFound();

  const [history, names] = await Promise.all([
    listTargetHistory([{ type: "support_request", id: ticket.id }]),
    staffNames([ticket.handledBy]),
  ]);
  const c = ticket.customer;
  const s = ticket.subscription;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/suporte", label: "Suporte" }}
        title={<span className="font-mono">{ticket.protocol}</span>}
        description={`Aberto em ${formatDateTime(ticket.createdAt)} (${formatAge(ticket.createdAt)})`}
        action={<StatusBadge tone={staffSupportTone[ticket.status]}>{staffSupportStatusLabels[ticket.status]}</StatusBadge>}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel title={ticket.subject} description={supportCategoryLabels[ticket.category]}>
            <p className="rounded-md bg-slate-50 p-3 text-sm leading-relaxed whitespace-pre-line text-slate-700">
              {ticket.description}
            </p>
            {s ? (
              <p className="mt-3 text-[13px] text-muted-foreground">
                Assinatura: {s.planName} · {s.street}, {s.number} · {s.district} · {s.city}/{s.state}
              </p>
            ) : null}
          </Panel>

          <Panel title="Resposta que o cliente vê">
            {ticket.staffReply ? (
              <>
                <p className="rounded-md border border-brand-100 bg-brand-50/60 p-3 text-sm leading-relaxed whitespace-pre-line text-navy-900">
                  {ticket.staffReply}
                </p>
                {ticket.staffReplyAt ? (
                  <p className="mt-2 text-xs text-muted-foreground">Respondido em {formatDateTime(ticket.staffReplyAt)}</p>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma resposta. O cliente vê só a situação do chamado.</p>
            )}
          </Panel>

          <Panel title="Histórico">
            <HistoryList items={history} empty="Nenhuma ação da equipe ainda." />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Cliente">
            {c ? (
              <>
                <InfoList
                  items={[
                    { label: "Nome", value: c.fullName },
                    { label: "Telefone", value: formatPhone(c.phone) },
                    { label: "E-mail", value: c.email },
                  ]}
                />
                <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">
                  <a
                    href={`https://wa.me/55${c.phone}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(buttonVariants(), "h-10 bg-emerald-600 px-3 hover:bg-emerald-700")}
                  >
                    <MessageCircle aria-hidden />
                    Chamar no WhatsApp
                  </a>
                  <Link href={`/admin/clientes/${c.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                    Abrir ficha do cliente →
                  </Link>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Cliente não encontrado.</p>
            )}
          </Panel>

          <Panel
            title="Atendimento"
            description={
              ticket.handledBy
                ? `Responsável: ${names.get(ticket.handledBy) ?? "—"}${ticket.handledAt ? ` · ${formatAge(ticket.handledAt)}` : ""}`
                : "Ninguém assumiu ainda. Quem salvar passa a ser o responsável."
            }
          >
            <SupportUpdateForm
              id={ticket.id}
              updatedAt={ticket.updatedAt}
              status={ticket.status}
              reply={ticket.staffReply}
              allowed={allowedSupportStatuses(ticket.status)}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
