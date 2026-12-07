import { ArrowRight, Headset, Wifi } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Panel, StatusBadge, WhatsAppHelp } from "@/features/customer-area/components/ui";
import {
  getSubscriptions,
  getSupportRequests,
  OPEN_SUPPORT,
  subscriptionStatusLabels,
  subscriptionTone,
  supportStatusLabels,
  supportTone,
} from "@/features/customer-area/data";
import { requireCustomer } from "@/features/customer-area/session";
import { PaymentsSummary, PaymentsSummaryLoading } from "@/features/payments/components/payments-summary";
import { formatBRL, formatDateTime } from "@/lib/format";

const linkClass = "inline-flex items-center gap-1 text-sm font-medium text-brand-600 underline-offset-4 hover:underline";

export default async function CustomerDashboardPage() {
  const context = await requireCustomer();
  const [subscriptions, requests] = await Promise.all([getSubscriptions(context), getSupportRequests(context, 20)]);
  const openRequests = requests.filter((r) => OPEN_SUPPORT.includes(r.status));

  return (
    <>
      {subscriptions.length === 0 ? (
        <Panel title="Seu plano">
          <p className="text-sm text-muted-foreground">Nenhum plano vinculado à sua conta ainda.</p>
        </Panel>
      ) : (
        subscriptions.map((s) => (
          <Panel
            key={s.id}
            title="Seu plano"
            action={<StatusBadge tone={subscriptionTone[s.status]}>{subscriptionStatusLabels[s.status]}</StatusBadge>}
          >
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <p className="font-heading text-2xl font-semibold text-navy-900">{s.planName}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatBRL(s.monthlyPriceCents)} por mês · vencimento todo dia {s.dueDay}
                </p>
              </div>
              <Link href="/area-do-cliente/plano" className={linkClass}>
                Detalhes do plano <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </Panel>
        ))
      )}

      <Suspense fallback={<PaymentsSummaryLoading />}>
        <PaymentsSummary context={context} />
      </Suspense>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Wi-Fi">
          {subscriptions.length ? (
            <ul className="space-y-2">
              {subscriptions.map((s) => (
                <li key={s.id} className="flex items-center gap-2 text-sm">
                  <Wifi className="size-4 text-brand-600" aria-hidden />
                  <span className="text-muted-foreground">Rede:</span>
                  <span className="font-medium text-navy-900">{s.wifiSsid ?? "ainda não cadastrada"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Sem rede cadastrada.</p>
          )}
          <Link href="/area-do-cliente/wifi" className={`${linkClass} mt-4`}>
            Ver senha do Wi-Fi <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Panel>

        <Panel title="Suporte">
          {openRequests.length ? (
            <ul className="space-y-3">
              {openRequests.slice(0, 3).map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-navy-900">{r.subject}</p>
                    <p className="text-[13px] text-muted-foreground">
                      <span className="font-mono">{r.protocol}</span> · {formatDateTime(r.createdAt)}
                    </p>
                    {r.staffReply ? <p className="text-[13px] font-medium text-brand-700">Resposta da equipe disponível</p> : null}
                  </div>
                  <StatusBadge tone={supportTone[r.status]}>{supportStatusLabels[r.status]}</StatusBadge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Headset className="size-4" aria-hidden />
              Nenhuma solicitação em aberto.
            </p>
          )}
          <Link href="/area-do-cliente/suporte" className={`${linkClass} mt-4`}>
            {openRequests.length ? "Ver solicitações" : "Abrir uma solicitação"} <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Panel>
      </div>

      <Panel title="Precisa falar com a equipe?" description="Atendimento pelo WhatsApp.">
        <WhatsAppHelp message="Olá! Sou cliente ITAFIBRA e preciso de atendimento." />
      </Panel>
    </>
  );
}
