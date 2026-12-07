"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { cn } from "@/lib/utils";

import type { ActionResult } from "../action-utils";

type Action = (prev: ActionResult | undefined, formData: FormData) => Promise<ActionResult>;

/**
 * Botão que dispara uma ação do painel com campos fixos e mostra o
 * resultado ao lado. Opcionalmente pede confirmação antes.
 */
export function InlineActionButton({
  action,
  fields,
  label,
  confirm,
  variant = "outline",
}: {
  action: Action;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  variant?: "outline" | "danger" | "primary";
}) {
  const [state, run, pending] = useActionState(action, undefined);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-2"
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        disabled={pending}
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors disabled:opacity-60",
          variant === "outline" && "bg-white text-navy-900 hover:bg-slate-50",
          variant === "danger" && "border-red-200 bg-white text-red-700 hover:bg-red-50",
          variant === "primary" && "border-brand-600 bg-brand-600 text-white hover:bg-brand-700",
        )}
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
        {label}
      </button>
      {state ? (
        <span role={state.ok ? "status" : "alert"} className={cn("text-xs", state.ok ? "text-emerald-700" : "text-red-700")}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
