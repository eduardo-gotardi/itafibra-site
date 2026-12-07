"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

/**
 * Senha provisória recém-gerada. Fica só na memória desta tela: ao sair
 * ou recarregar, some e não pode ser vista de novo.
 */
export function TemporaryPassword({ password, login }: { password: string; login?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="flex items-center gap-2 font-semibold">
        <KeyRound className="size-4" aria-hidden /> Senha provisória
      </p>
      {login ? (
        <p className="mt-2">
          Login: <span className="font-medium break-all">{login}</span>
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="rounded border border-amber-300 bg-white px-2.5 py-1.5 font-mono text-[15px] tracking-wide text-navy-900 select-all">
          {password}
        </code>
        <Button type="button" variant="outline" size="sm" onClick={copy} className="h-8">
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? "Copiada" : "Copiar"}
        </Button>
      </div>
      <p className="mt-3 leading-relaxed">
        Mostrada <strong>só agora</strong>. Entregue à pessoa por um canal seguro (ex.: em mensagem separada no WhatsApp).
        No primeiro acesso ela cria a própria senha.
      </p>
    </div>
  );
}
