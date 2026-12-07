"use client";

import { Check, Copy, Loader2, QrCode, X } from "lucide-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { formatBRL, formatIsoDate } from "@/lib/format";

import { getInvoicePixAction, type PixResult } from "../actions";

/** Botão de copiar com retorno visual. */
export function CopyButton({ value, label, copiedLabel = "Copiado" }: { value: string; label: string; copiedLabel?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2500);
  }
  return (
    <Button type="button" variant="outline" className="h-9 px-3" onClick={copy}>
      {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
      {state === "copied" ? copiedLabel : state === "failed" ? "Copie manualmente" : label}
    </Button>
  );
}

/**
 * PIX de uma mensalidade: só é pedido ao servidor quando o cliente clica.
 * O código vem do SGP; o pagamento vai direto para a conta da empresa.
 */
export function PixPayment({
  subscriptionId,
  invoiceId,
  children,
}: {
  subscriptionId: string;
  invoiceId: number;
  /** Outras opções de pagamento (boleto…), mostradas ao lado do botão */
  children?: React.ReactNode;
}) {
  const [result, setResult] = useState<PixResult | null>(null);
  const [pending, startTransition] = useTransition();

  function load() {
    startTransition(async () => {
      setResult(await getInvoicePixAction(subscriptionId, invoiceId));
    });
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        {result?.ok ? null : (
          <Button type="button" className="h-9 px-3" onClick={load} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <QrCode aria-hidden />}
            Pagar com PIX
          </Button>
        )}
        {children}
      </div>
      {result && !result.ok ? (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {result.message}
        </p>
      ) : null}
      {result?.ok ? <PixDetails result={result} onClose={() => setResult(null)} /> : null}
    </div>
  );
}

function PixDetails({ result, onClose }: { result: Extract<PixResult, { ok: true }>; onClose: () => void }) {
  return (
    <div className="mt-4 w-full rounded-lg border border-brand-100 bg-brand-50/40 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-navy-900">
          PIX de {formatBRL(result.totalCents)} · vencimento {formatIsoDate(result.dueDate)}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-navy-900"
          aria-label="Fechar PIX"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
        {/* eslint-disable-next-line @next/next/no-img-element -- QR gerado no servidor (data URL) */}
        <img
          src={result.qrDataUrl}
          alt="QR Code do PIX desta mensalidade"
          width={184}
          height={184}
          className="size-46 shrink-0 self-center rounded-md border bg-white p-2 sm:self-start"
        />
        <div className="min-w-0 flex-1 space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-[13px] text-slate-700">
            <li>Abra o app do seu banco e escolha pagar com PIX.</li>
            <li>Leia o QR Code ou use o PIX copia e cola.</li>
            <li>Confira o valor e o recebedor antes de confirmar.</li>
          </ol>
          <code className="block max-h-24 overflow-y-auto rounded-md border bg-white px-3 py-2 font-mono text-[12px] break-all text-navy-900 select-all">
            {result.code}
          </code>
          <CopyButton value={result.code} label="Copiar código PIX" />
          <p className="text-[13px] text-muted-foreground">
            Depois de pagar, a confirmação pode levar alguns minutos para aparecer aqui.
          </p>
        </div>
      </div>
    </div>
  );
}
