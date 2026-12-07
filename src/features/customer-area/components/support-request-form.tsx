"use client";

import { Loader2, Send } from "lucide-react";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { createSupportRequestAction } from "../actions";
import { SUPPORT_CATEGORIES, supportCategoryLabels } from "../schemas";
import { Field, FormAlert, inputClass } from "./form-bits";

type SubscriptionOption = { id: string; label: string };

export function SupportRequestForm({ subscriptions }: { subscriptions: SubscriptionOption[] }) {
  const [state, action, pending] = useActionState(createSupportRequestAction, undefined);
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const values = state && !state.ok ? state.values : undefined;

  return (
    // Após sucesso o formulário é recriado (key) para limpar os campos.
    <form key={state?.ok ? state.protocol : "form"} action={action} noValidate className="space-y-5">
      {state?.ok ? (
        <FormAlert tone="success">
          Solicitação registrada com o protocolo <strong className="font-mono">{state.protocol}</strong>. A equipe
          ITAFIBRA vai acompanhar por aqui.
        </FormAlert>
      ) : state && !state.ok && !errors ? (
        <FormAlert>{state.message}</FormAlert>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        {/* key: o React 19 não reaplica defaultValue de <select> depois do reset do
            formulário; recriar o campo mantém a opção escolhida quando há erro. */}
        <Field key={`categoria-${values?.category ?? ""}`} label="Assunto" error={errors?.category}>
          {(a11y) => (
            <select
              {...a11y}
              name="category"
              defaultValue={values?.category ?? ""}
              className={cn(inputClass, "pr-8")}
              required
            >
              <option value="" disabled>
                Selecione…
              </option>
              {SUPPORT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {supportCategoryLabels[c]}
                </option>
              ))}
            </select>
          )}
        </Field>

        {subscriptions.length > 1 ? (
          <Field key={`instalacao-${values?.subscriptionId ?? ""}`} label="Instalação" error={errors?.subscriptionId} optional>
            {(a11y) => (
              <select
                {...a11y}
                name="subscriptionId"
                defaultValue={values?.subscriptionId ?? ""}
                className={cn(inputClass, "pr-8")}
              >
                <option value="">Não se aplica</option>
                {subscriptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ) : (
          <input type="hidden" name="subscriptionId" value={subscriptions[0]?.id ?? ""} />
        )}

        <Field label="Resumo" error={errors?.subject} className="sm:col-span-2">
          {(a11y) => (
            <input
              {...a11y}
              name="subject"
              defaultValue={values?.subject}
              maxLength={120}
              placeholder="Ex.: Internet caindo à noite"
              className={inputClass}
              required
            />
          )}
        </Field>

        <DescriptionField error={errors?.description} defaultValue={values?.description} />
      </div>

      <Button type="submit" disabled={pending} className="h-11 w-full bg-brand-600 text-[15px] font-semibold hover:bg-brand-700 sm:w-auto sm:px-6">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        {pending ? "Enviando…" : "Abrir solicitação"}
      </Button>
    </form>
  );
}

/** Fica dentro do formulário com key: o contador zera junto com os campos. */
function DescriptionField({ error, defaultValue }: { error?: string; defaultValue?: string }) {
  const [length, setLength] = useState(defaultValue?.length ?? 0);
  return (
    <Field label="Descreva o que está acontecendo" error={error} hint={`${length}/2000 caracteres`} className="sm:col-span-2">
      {(a11y) => (
        <textarea
          {...a11y}
          name="description"
          defaultValue={defaultValue}
          rows={5}
          maxLength={2000}
          onChange={(e) => setLength(e.currentTarget.value.length)}
          placeholder="Desde quando acontece, em quais aparelhos, se já reiniciou o roteador…"
          className={cn(inputClass, "h-auto min-h-32 py-2.5 leading-relaxed")}
          required
        />
      )}
    </Field>
  );
}
