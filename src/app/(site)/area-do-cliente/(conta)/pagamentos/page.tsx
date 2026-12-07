import { ExternalLink, ReceiptText, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";

import { buttonVariants } from "@/components/ui/button";
import { Panel, StatusBadge, WhatsAppHelp } from "@/features/customer-area/components/ui";
import { requireCustomer } from "@/features/customer-area/session";
import { CopyButton, PixPayment } from "@/features/payments/components/pix-payment";
import { getCustomerPayments, type InvoiceView, type PaymentAccountView } from "@/features/payments/data";
import { formatBRL, formatIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pagamentos · Área do cliente" };

// Sempre consulta o SGP na hora: nada de mensalidade "paga" aparecendo como em aberto por cache.
export const dynamic = "force-dynamic";

const HELP_MESSAGE = "Olá! Sou cliente ITAFIBRA e preciso de ajuda com a minha mensalidade.";

function Unavailable({ text }: { text: string }) {
  return (
    <Panel title="Pagamentos" description={text}>
      <WhatsAppHelp message={HELP_MESSAGE} />
    </Panel>
  );
}

function OpenInvoice({ invoice, subscriptionId }: { invoice: InvoiceView; subscriptionId: string }) {
  const charged = invoice.totalCents !== invoice.amountCents;
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-heading text-lg font-semibold text-navy-900">{formatBRL(invoice.totalCents)}</p>
          <p className="text-[13px] text-muted-foreground">
            Vencimento {formatIsoDate(invoice.dueDate)}
            {charged
              ? invoice.totalCents < invoice.amountCents
                ? ` · com desconto (valor original ${formatBRL(invoice.amountCents)})`
                : ` · com juros e multa (valor original ${formatBRL(invoice.amountCents)})`
              : null}
            {invoice.documentNumber ? ` · documento ${invoice.documentNumber}` : null}
          </p>
        </div>
        <StatusBadge tone={invoice.overdue ? "danger" : "info"}>{invoice.overdue ? "Vencida" : "Em aberto"}</StatusBadge>
      </div>
      <PixPayment subscriptionId={subscriptionId} invoiceId={invoice.id}>
        {invoice.boletoUrl ? (
          <a
            href={invoice.boletoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "outline" }), "h-9 px-3")}
          >
            <ReceiptText aria-hidden />
            Boleto (2ª via)
            <ExternalLink className="size-3.5 opacity-60" aria-hidden />
          </a>
        ) : null}
        {invoice.digitableLine ? <CopyButton value={invoice.digitableLine.replace(/\D/g, "")} label="Copiar linha digitável" copiedLabel="Linha copiada" /> : null}
      </PixPayment>
    </li>
  );
}

function Account({ account, showAddress }: { account: PaymentAccountView; showAddress: boolean }) {
  const description = showAddress ? `${account.planName} · ${account.address}` : account.planName;

  if (account.state === "unlinked") {
    return (
      <Panel title="Mensalidades" description={description}>
        <p className="text-sm text-muted-foreground">
          Sua conta ainda não está ligada ao sistema de cobrança. Enquanto isso, fale com a equipe pelo WhatsApp para
          receber o boleto ou o PIX.
        </p>
        <div className="mt-4">
          <WhatsAppHelp message={HELP_MESSAGE} />
        </div>
      </Panel>
    );
  }

  if (account.state === "error") {
    return (
      <Panel title="Mensalidades" description={description}>
        <p className="text-sm text-muted-foreground">
          Não foi possível consultar suas mensalidades agora. Tente de novo em alguns minutos ou fale com a equipe.
        </p>
        <div className="mt-4">
          <WhatsAppHelp message={HELP_MESSAGE} />
        </div>
      </Panel>
    );
  }

  return (
    <>
      <Panel
        title="Mensalidades em aberto"
        description={description}
        action={
          account.open.length ? (
            <div className="text-right">
              <p className="text-[13px] text-muted-foreground">Total em aberto</p>
              <p className="font-heading text-lg font-semibold text-navy-900">{formatBRL(account.openTotalCents)}</p>
            </div>
          ) : (
            <StatusBadge tone="success">Tudo em dia</StatusBadge>
          )
        }
      >
        {account.open.length === 0 ? (
          <p className="text-sm text-muted-foreground">Você não tem mensalidades em aberto. Obrigado!</p>
        ) : (
          <>
            {account.overdueCount ? (
              <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-[13px] text-red-800 ring-1 ring-red-200 ring-inset">
                {account.overdueCount === 1 ? "1 mensalidade vencida." : `${account.overdueCount} mensalidades vencidas.`} O
                valor já inclui juros e multa calculados pelo sistema de cobrança.
              </p>
            ) : null}
            <ul className="divide-y">
              {account.open.map((invoice) => (
                <OpenInvoice key={invoice.id} invoice={invoice} subscriptionId={account.subscriptionId} />
              ))}
            </ul>
          </>
        )}
      </Panel>

      {account.paid.length ? (
        <Panel title="Pagas recentemente" description={showAddress ? description : undefined}>
          <ul className="divide-y">
            {account.paid.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
                <span>
                  <span className="font-medium text-navy-900">{formatBRL(invoice.totalCents)}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    Vencimento {formatIsoDate(invoice.dueDate)}
                    {invoice.paidDate ? ` · pago em ${formatIsoDate(invoice.paidDate)}` : null}
                  </span>
                </span>
                <StatusBadge tone="success">Pago</StatusBadge>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}

export default async function PaymentsPage() {
  const context = await requireCustomer();
  const payments = await getCustomerPayments(context);

  if (payments.availability !== "ok") {
    return <Unavailable text="A consulta de mensalidades está indisponível no momento. Fale com a equipe pelo WhatsApp." />;
  }
  if (payments.accounts.length === 0) {
    return <Unavailable text="Nenhum plano ativo vinculado à sua conta." />;
  }

  return (
    <>
      {payments.accounts.map((account) => (
        <Account key={account.subscriptionId} account={account} showAddress={payments.accounts.length > 1} />
      ))}

      <div className="flex items-start gap-3 rounded-lg border bg-white p-5 text-sm leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
        <p>
          O PIX e o boleto são gerados pelo sistema de cobrança da ITAFIBRA e o pagamento vai direto para a conta da
          empresa. Confira sempre o valor e o recebedor no app do banco antes de confirmar. Dúvidas? Fale com a equipe
          pelo WhatsApp.
        </p>
      </div>
    </>
  );
}
