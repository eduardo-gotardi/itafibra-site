import "server-only";

import { ArrowRight, CircleCheck, Wallet } from "lucide-react";
import Link from "next/link";

import { Panel, StatusBadge } from "@/features/customer-area/components/ui";
import type { CustomerContext } from "@/features/customer-area/session";
import { formatBRL } from "@/lib/format";

import { getCustomerPayments, logPaymentsError } from "../data";

const linkClass = "inline-flex items-center gap-1 text-sm font-medium text-brand-600 underline-offset-4 hover:underline";

/** Resumo das mensalidades no início da Área do cliente. Falha sem derrubar a página. */
export async function PaymentsSummary({ context }: { context: CustomerContext }) {
  let body: React.ReactNode = (
    <p className="text-sm text-muted-foreground">Veja suas mensalidades e pague com PIX ou boleto.</p>
  );
  let badge: React.ReactNode = null;

  try {
    const payments = await getCustomerPayments(context);
    const ok = payments.availability === "ok" ? payments.accounts.filter((a) => a.state === "ok") : [];
    if (ok.length) {
      const open = ok.reduce((n, a) => n + a.open.length, 0);
      const overdue = ok.reduce((n, a) => n + a.overdueCount, 0);
      const total = ok.reduce((n, a) => n + a.openTotalCents, 0);
      if (open === 0) {
        body = (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CircleCheck className="size-4" aria-hidden />
            Nenhuma mensalidade em aberto.
          </p>
        );
      } else {
        badge = overdue ? <StatusBadge tone="danger">{overdue === 1 ? "1 vencida" : `${overdue} vencidas`}</StatusBadge> : null;
        body = (
          <p className="flex items-center gap-2 text-sm text-navy-900">
            <Wallet className="size-4 text-brand-600" aria-hidden />
            {open === 1 ? "1 mensalidade em aberto" : `${open} mensalidades em aberto`} · {formatBRL(total)}
          </p>
        );
      }
    }
  } catch (error) {
    logPaymentsError("resumo-inicio", error);
  }

  return (
    <Panel title="Pagamentos" action={badge}>
      {body}
      <Link href="/area-do-cliente/pagamentos" className={`${linkClass} mt-4`}>
        Ver mensalidades e pagar <ArrowRight className="size-4" aria-hidden />
      </Link>
    </Panel>
  );
}

export function PaymentsSummaryLoading() {
  return (
    <Panel title="Pagamentos">
      <p className="text-sm text-muted-foreground">Consultando suas mensalidades…</p>
    </Panel>
  );
}
