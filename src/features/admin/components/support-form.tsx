"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import type { SupportStatus } from "@/features/customer-area/data";
import { Field, FormAlert, inputClass } from "@/features/customer-area/components/form-bits";
import { cn } from "@/lib/utils";

import { updateSupportAction } from "../actions/support";
import { SUPPORT_REPLY_MAX, staffSupportStatusLabels, supportStatusOptionLabel } from "../support-rules";

/**
 * Fica montado em qualquer situação do chamado (a mensagem de sucesso sobrevive
 * à revalidação). O <form> é recriado quando o chamado muda (updatedAt) ou
 * quando há erro, para os campos mostrarem o valor certo depois do reset do React.
 */
export function SupportUpdateForm({
  id,
  updatedAt,
  status,
  reply,
  allowed,
}: {
  id: string;
  updatedAt: string;
  status: SupportStatus;
  reply: string | null;
  allowed: readonly SupportStatus[];
}) {
  const [state, action, pending] = useActionState(updateSupportAction, undefined);
  const values = state && !state.ok ? state.values : undefined;
  const formKey = `${updatedAt}|${values ? `${values.status}|${values.reply}` : ""}`;

  return (
    <form key={formKey} action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="updatedAt" value={updatedAt} />
      {state ? <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert> : null}

      <Field label="Situação">
        {(a11y) => (
          <select {...a11y} name="status" defaultValue={values?.status ?? status} className={inputClass}>
            <option value={status}>{staffSupportStatusLabels[status]} (atual)</option>
            {allowed.map((s) => (
              <option key={s} value={s}>
                {supportStatusOptionLabel(status, s)}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field
        label="Resposta para o cliente"
        optional
        hint="Aparece na Área do cliente. Curta e objetiva; a conversa continua pelo WhatsApp. Deixe vazio para não mostrar nada."
        error={state && !state.ok ? state.fieldErrors?.reply : undefined}
      >
        {(a11y) => (
          <textarea
            {...a11y}
            name="reply"
            rows={4}
            maxLength={SUPPORT_REPLY_MAX}
            defaultValue={values?.reply ?? reply ?? ""}
            className={cn(inputClass, "h-auto py-2 leading-relaxed")}
            placeholder="Ex.: Técnico agendado para amanhã à tarde."
          />
        )}
      </Field>

      <Button type="submit" disabled={pending} className="h-10 px-4">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {pending ? "Salvando…" : "Salvar atendimento"}
      </Button>
    </form>
  );
}
