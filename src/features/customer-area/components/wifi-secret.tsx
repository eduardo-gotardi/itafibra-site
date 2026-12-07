"use client";

import { Check, Copy, Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { revealWifiPasswordAction } from "../actions";

const AUTO_HIDE_MS = 60_000;

/**
 * Senha do Wi-Fi: só é buscada no servidor quando o cliente pede, e some
 * sozinha depois de 1 minuto. Nunca vem junto com o HTML da página.
 */
export function WifiSecret({ subscriptionId }: { subscriptionId: string }) {
  const [password, setPassword] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function hide() {
    if (timer.current) clearTimeout(timer.current);
    setPassword(null);
    setCopied(false);
  }

  function reveal() {
    setMessage(null);
    startTransition(async () => {
      const result = await revealWifiPasswordAction(subscriptionId);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setPassword(result.password);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(hide, AUTO_HIDE_MS);
    });
  }

  async function copy() {
    if (!password) return;
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage("Não foi possível copiar. Selecione e copie manualmente.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <code
          className="min-w-[12ch] rounded-md border bg-slate-50 px-3 py-2 font-mono text-[15px] tracking-wide text-navy-900 select-all"
          aria-live="polite"
        >
          {password ?? "••••••••••"}
        </code>
        {password ? (
          <>
            <Button type="button" variant="outline" className="h-10 px-3" onClick={copy}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copiada" : "Copiar"}
            </Button>
            <Button type="button" variant="ghost" className="h-10 px-3" onClick={hide}>
              <EyeOff aria-hidden />
              Ocultar
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" className="h-10 px-3" onClick={reveal} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Eye aria-hidden />}
            Mostrar senha
          </Button>
        )}
      </div>
      {message ? (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {message}
        </p>
      ) : password ? (
        <p className="mt-2 text-[13px] text-muted-foreground">A senha será ocultada automaticamente em 1 minuto.</p>
      ) : null}
    </div>
  );
}
