import "server-only";

import { addressLine, getCustomerDetails, getSubscriptions, type SubscriptionStatus } from "@/features/customer-area/data";
import type { CustomerContext } from "@/features/customer-area/session";
import { DISPLAY_TIME_ZONE } from "@/lib/format";
import { sgpConfig, sgpErrorKind, sgpListarTitulos } from "@/server/sgp/client";
import { getAdminClient } from "@/server/supabase/admin-client";

import { isOverdue, parseInvoices, sortByDueDate, todayIn, type Invoice } from "./sgp";

/**
 * Leituras da central de pagamentos. O número do contrato do SGP vem do
 * vínculo gravado no banco (lido com a chave de serviço, só para
 * assinaturas cuja posse já foi conferida), nunca do navegador.
 */

export type PaymentsAvailability = "ok" | "not_configured" | "not_ready";

/** O que vai para a tela: sem o código PIX (gerado só quando o cliente pede). */
export type InvoiceView = Omit<Invoice, "pixCode" | "contractId"> & { overdue: boolean };

export function toInvoiceView(invoice: Invoice, today: string): InvoiceView {
  // Lista explícita: nada de espalhar o objeto inteiro
  return {
    id: invoice.id,
    documentNumber: invoice.documentNumber,
    status: invoice.status,
    amountCents: invoice.amountCents,
    totalCents: invoice.totalCents,
    dueDate: invoice.dueDate,
    paidDate: invoice.paidDate,
    boletoUrl: invoice.boletoUrl,
    paymentPageUrl: invoice.paymentPageUrl,
    digitableLine: invoice.digitableLine,
    overdue: isOverdue(invoice, today),
  };
}

export function paymentsToday(): string {
  return todayIn(DISPLAY_TIME_ZONE);
}

export function logPaymentsError(where: string, error: unknown) {
  console.error(`[pagamentos] ${where}: ${sgpErrorKind(error)}`);
}

/* --------------------------- Vínculo com o SGP --------------------------- */

export type SgpLink = { subscriptionId: string; contractId: number | null; linkedAt: string | null };

/**
 * Vínculos das assinaturas informadas, sempre filtrando também pelo cliente.
 * Sem a migração 0005 aplicada, devolve "not_ready" em vez de quebrar a tela.
 */
export async function readSgpLinks(
  customerId: string,
  subscriptionIds: string[],
): Promise<{ ready: true; links: Map<string, SgpLink> } | { ready: false }> {
  if (subscriptionIds.length === 0) return { ready: true, links: new Map() };
  const { data, error } = await getAdminClient()
    .from("subscriptions")
    .select("id, sgp_contract_id, sgp_linked_at")
    .eq("customer_id", customerId)
    .in("id", subscriptionIds);
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204") return { ready: false };
    throw new Error(`subscriptions: ${error.code ?? "unknown"}`);
  }
  const links = new Map<string, SgpLink>();
  for (const row of data ?? []) {
    links.set(row.id as string, {
      subscriptionId: row.id as string,
      contractId: (row.sgp_contract_id as number | null) ?? null,
      linkedAt: (row.sgp_linked_at as string | null) ?? null,
    });
  }
  return { ready: true, links };
}

/* -------------------------------- Faturas -------------------------------- */

const OPEN_LIMIT = 36;
const PAID_LIMIT = 6;

/** Faturas em aberto e últimas pagas de um contrato, já conferidas (contrato + CPF). */
export async function loadContractInvoices(
  contractId: number,
  document: string,
): Promise<{ open: Invoice[]; paid: Invoice[] }> {
  const config = sgpConfig();
  if (!config) throw new Error("sgp:not_configured");
  const owner = { contractId, document };
  const [openRaw, paidRaw] = await Promise.all([
    sgpListarTitulos({ contractId, status: "abertos", limit: OPEN_LIMIT }),
    sgpListarTitulos({ contractId, status: "pagos", limit: PAID_LIMIT }),
  ]);
  const open = parseInvoices(openRaw, owner, config.baseUrl);
  const paid = parseInvoices(paidRaw, owner, config.baseUrl);
  if (open.discarded || paid.discarded) {
    // Só a contagem: nunca o conteúdo
    console.warn(`[pagamentos] faturas descartadas na conferência: ${open.discarded + paid.discarded}`);
  }
  return {
    open: sortByDueDate(open.invoices.filter((i) => i.status === "OPEN"), "asc"),
    paid: sortByDueDate(paid.invoices.filter((i) => i.status === "PAID"), "desc").slice(0, PAID_LIMIT),
  };
}

/* ---------------------------- Área do cliente ---------------------------- */

export type PaymentAccountView = {
  subscriptionId: string;
  planName: string;
  address: string;
  subscriptionStatus: SubscriptionStatus;
  state: "unlinked" | "ok" | "error";
  open: InvoiceView[];
  paid: InvoiceView[];
  openTotalCents: number;
  overdueCount: number;
};

export type CustomerPayments = { availability: PaymentsAvailability; accounts: PaymentAccountView[] };

export async function getCustomerPayments(ctx: CustomerContext): Promise<CustomerPayments> {
  const subscriptions = (await getSubscriptions(ctx)).filter((s) => s.status !== "CANCELADA");
  if (!sgpConfig()) return { availability: "not_configured", accounts: [] };

  const linkResult = await readSgpLinks(
    ctx.customer.id,
    subscriptions.map((s) => s.id),
  );
  if (!linkResult.ready) return { availability: "not_ready", accounts: [] };

  const needsSgp = subscriptions.some((s) => linkResult.links.get(s.id)?.contractId);
  const document = needsSgp ? (await getCustomerDetails(ctx)).cpf : "";
  const today = paymentsToday();

  const accounts = await Promise.all(
    subscriptions.map(async (s): Promise<PaymentAccountView> => {
      const base = {
        subscriptionId: s.id,
        planName: s.planName,
        address: addressLine(s.address),
        subscriptionStatus: s.status,
        open: [] as InvoiceView[],
        paid: [] as InvoiceView[],
        openTotalCents: 0,
        overdueCount: 0,
      };
      const contractId = linkResult.links.get(s.id)?.contractId;
      if (!contractId) return { ...base, state: "unlinked" };
      try {
        const { open, paid } = await loadContractInvoices(contractId, document);
        const openViews = open.map((i) => toInvoiceView(i, today));
        return {
          ...base,
          state: "ok",
          open: openViews,
          paid: paid.map((i) => toInvoiceView(i, today)),
          openTotalCents: openViews.reduce((sum, i) => sum + i.totalCents, 0),
          overdueCount: openViews.filter((i) => i.overdue).length,
        };
      } catch (error) {
        logPaymentsError("listar-faturas", error);
        return { ...base, state: "error" };
      }
    }),
  );

  return { availability: "ok", accounts };
}
