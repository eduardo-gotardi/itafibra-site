"use server";

import QRCode from "qrcode";

import { getCustomerDetails } from "@/features/customer-area/data";
import { requireCustomer } from "@/features/customer-area/session";
import { rateLimit } from "@/server/rate-limit";
import { sgpConfig, sgpGerarPix, sgpListarTitulos } from "@/server/sgp/client";

import { logPaymentsError, readSgpLinks } from "./data";
import { extractPixCode, findPayableInvoice, parseInvoices } from "./sgp";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PixResult =
  | { ok: true; code: string; qrDataUrl: string; totalCents: number; dueDate: string }
  | { ok: false; message: string };

const UNAVAILABLE = "Não foi possível gerar o PIX agora. Tente de novo em instantes ou use o boleto.";

/**
 * PIX de uma mensalidade. O cliente informa só QUAL fatura quer pagar; o
 * contrato vem do vínculo gravado no banco e a fatura é conferida de novo
 * no SGP (mesmo contrato, mesmo CPF, ainda em aberto) antes de gerar.
 * O dinheiro vai direto do banco do cliente para a conta da empresa; o
 * site não recebe nem guarda pagamento.
 */
export async function getInvoicePixAction(subscriptionId: string, invoiceId: number): Promise<PixResult> {
  const context = await requireCustomer();
  if (typeof subscriptionId !== "string" || !UUID.test(subscriptionId) || !Number.isSafeInteger(invoiceId) || invoiceId <= 0) {
    return { ok: false, message: "Mensalidade não encontrada." };
  }
  if (!rateLimit(`pix:${context.userId}`, 12, 10 * 60_000).allowed) {
    return { ok: false, message: "Muitos pedidos seguidos. Aguarde alguns minutos." };
  }
  const config = sgpConfig();
  if (!config) return { ok: false, message: UNAVAILABLE };

  try {
    // 1. A assinatura é do cliente da sessão (RLS + filtro explícito)
    const { data: owned, error: ownError } = await context.supabase
      .from("subscriptions")
      .select("id")
      .eq("id", subscriptionId)
      .eq("customer_id", context.customer.id)
      .maybeSingle();
    if (ownError) throw ownError;
    if (!owned) return { ok: false, message: "Mensalidade não encontrada." };

    // 2. Contrato do SGP pelo vínculo gravado
    const links = await readSgpLinks(context.customer.id, [owned.id as string]);
    const contractId = links.ready ? links.links.get(owned.id as string)?.contractId : null;
    if (!contractId) return { ok: false, message: "Esta conta ainda não está ligada ao sistema de cobrança." };

    // 3. A fatura existe, é deste contrato e deste CPF, e continua em aberto
    const { cpf } = await getCustomerDetails(context);
    const raw = await sgpListarTitulos({ contractId, status: "abertos", invoiceId, limit: 5 });
    const { invoices } = parseInvoices(raw, { contractId, document: cpf }, config.baseUrl);
    const invoice = findPayableInvoice(invoices, invoiceId);
    if (!invoice) return { ok: false, message: "Esta mensalidade não está mais em aberto. Atualize a página." };

    // 4. Pede ao SGP (devolve o PIX válido ou gera um novo). O código da
    //    listagem pode estar vencido: só é usado se o SGP não responder.
    let code: string | null = null;
    try {
      code = extractPixCode(await sgpGerarPix(contractId, invoice.id));
    } catch (error) {
      logPaymentsError("pix-gerar", error);
    }
    code ??= invoice.pixCode;
    if (!code) {
      return { ok: false, message: "O PIX não está disponível para esta mensalidade. Use o boleto ou fale com a equipe." };
    }

    const svg = await QRCode.toString(code, { type: "svg", errorCorrectionLevel: "M", margin: 1 });
    return {
      ok: true,
      code,
      qrDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
      totalCents: invoice.totalCents,
      dueDate: invoice.dueDate,
    };
  } catch (error) {
    logPaymentsError("pix", error);
    return { ok: false, message: UNAVAILABLE };
  }
}
