"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { FormAlert, inputClass } from "@/features/customer-area/components/form-bits";
import { formatBRL } from "@/lib/format";

import { linkPlanToSgpAction } from "../actions/sgp-send";

type Option = { id: number; name: string; priceCents: number | null };

/** Escolha do plano do SGP que corresponde a este plano do site. */
export function SgpPlanLinkForm({ planId, current, options }: { planId: string; current: number | null; options: Option[] }) {
  const [state, action, pending] = useActionState(linkPlanToSgpAction, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="planId" value={planId} />
      {state ? <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert> : null}
      <label className="block text-sm font-medium text-navy-900" htmlFor="sgpPlanId">
        Plano no SGP
      </label>
      {/* key: depois de salvar, o React limpa o formulário; remontar mostra o valor salvo */}
      <select key={current ?? "nenhum"} id="sgpPlanId" name="sgpPlanId" defaultValue={current ? String(current) : ""} className={inputClass}>
        <option value="">— Não ligado (não envia ao SGP) —</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
            {o.priceCents !== null ? ` · ${formatBRL(o.priceCents)}` : ""} · nº {o.id}
          </option>
        ))}
      </select>
      <Button type="submit" variant="outline" disabled={pending} className="h-10 px-4">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {pending ? "Salvando…" : "Salvar ligação"}
      </Button>
    </form>
  );
}
