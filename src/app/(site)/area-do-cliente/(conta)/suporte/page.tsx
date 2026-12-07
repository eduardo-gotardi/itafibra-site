import { MessageSquareReply } from "lucide-react";
import type { Metadata } from "next";

import { SupportRequestForm } from "@/features/customer-area/components/support-request-form";
import { Panel, StatusBadge, WhatsAppHelp } from "@/features/customer-area/components/ui";
import {
  getSubscriptions,
  getSupportRequests,
  supportStatusLabels,
  supportTone,
} from "@/features/customer-area/data";
import { supportCategoryLabels } from "@/features/customer-area/schemas";
import { requireCustomer } from "@/features/customer-area/session";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Suporte · Área do cliente" };

export default async function SupportPage() {
  const context = await requireCustomer();
  const [subscriptions, requests] = await Promise.all([getSubscriptions(context), getSupportRequests(context)]);

  return (
    <>
      <Panel
        title="Fale com a equipe pelo WhatsApp"
        description="É o jeito mais rápido de ser atendido. Se preferir, registre a solicitação abaixo e a equipe acompanha por aqui."
      >
        <WhatsAppHelp message="Olá! Sou cliente ITAFIBRA e preciso de suporte." />
      </Panel>

      <Panel title="Nova solicitação" description="Conte o que está acontecendo. Você acompanha a situação nesta página.">
        <SupportRequestForm
          subscriptions={subscriptions.map((s) => ({ id: s.id, label: `${s.planName} · ${s.address.street}, ${s.address.number}` }))}
        />
      </Panel>

      <Panel title="Minhas solicitações" description={requests.length ? `${requests.length} no total` : undefined}>
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">Você ainda não abriu nenhuma solicitação.</p>
        ) : (
          <ul className="-my-3 divide-y">
            {requests.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-navy-900">{r.subject}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      <span className="font-mono">{r.protocol}</span> · {supportCategoryLabels[r.category]} ·{" "}
                      {formatDateTime(r.createdAt)}
                    </p>
                  </div>
                  <StatusBadge tone={supportTone[r.status]}>{supportStatusLabels[r.status]}</StatusBadge>
                </div>

                {r.staffReply ? (
                  <div className="mt-3 rounded-md border border-brand-100 bg-brand-50/60 p-3">
                    <p className="flex items-center gap-1.5 text-[13px] font-medium text-brand-700">
                      <MessageSquareReply className="size-4" aria-hidden />
                      Resposta da equipe
                      {r.staffReplyAt ? <span className="font-normal text-muted-foreground">· {formatDateTime(r.staffReplyAt)}</span> : null}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-navy-900">{r.staffReply}</p>
                  </div>
                ) : null}

                <details className="mt-2">
                  <summary className="cursor-pointer text-[13px] text-slate-600 hover:text-navy-900">Ver o que você escreveu</summary>
                  <p className="mt-2 rounded-md bg-slate-50 p-3 text-sm leading-relaxed whitespace-pre-line text-slate-700">
                    {r.description}
                  </p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
