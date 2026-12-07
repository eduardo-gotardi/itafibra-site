"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/features/customer-area/components/form-bits";
import { Panel } from "@/features/customer-area/components/ui";
import { cn } from "@/lib/utils";

import { approveRequestAction, decideRequestAction } from "../actions/requests";
import type { RequestDecision } from "../rules";
import { TemporaryPassword } from "./temporary-password";

/**
 * Fica montado mesmo depois da aprovação: a action revalida a página, que passa a
 * mostrar o pedido como APROVADA. Se o componente sumisse nesse momento, a senha
 * provisória (que só existe no resultado da action) se perderia.
 */
export function ApproveRequestPanel({
  protocol,
  email,
  approvable,
  sendsToSgp = false,
}: {
  protocol: string;
  email: string | null;
  approvable: boolean;
  /** true quando a aprovação também cria o cliente e o contrato no SGP */
  sendsToSgp?: boolean;
}) {
  const [state, action, pending] = useActionState(approveRequestAction, undefined);

  if (state?.ok) {
    return (
      <Panel title="Pedido aprovado">
        <div className="space-y-4">
          <FormAlert tone="success">{state.message}</FormAlert>
          {state.notice ? <FormAlert tone={state.notice.tone}>{state.notice.text}</FormAlert> : null}
          {state.temporaryPassword ? (
            <TemporaryPassword password={state.temporaryPassword} login={email ?? undefined} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhuma senha nova foi gerada. Se a ficha mostrar “Aguardando 1º acesso”, use “Gerar nova senha provisória” lá.
            </p>
          )}
          {state.customerId ? (
            <Link href={`/admin/clientes/${state.customerId}`} className="inline-block text-sm font-medium text-brand-700 hover:underline">
              Abrir ficha do cliente →
            </Link>
          ) : null}
        </div>
      </Panel>
    );
  }

  if (!approvable) return null;

  return (
    <Panel title="Aprovar">
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("Aprovar este pedido? Isso libera a Área do cliente com o e-mail informado.")) e.preventDefault();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="protocol" value={protocol} />
      {state && !state.ok ? <FormAlert>{state.message}</FormAlert> : null}
      {!email ? <FormAlert>Este pedido não tem e-mail, então não é possível criar o acesso do cliente.</FormAlert> : null}
      <p className="text-sm text-muted-foreground">
        Cria o cadastro do cliente e a assinatura (aguardando instalação) e gera uma senha provisória para o login{" "}
        <strong className="text-navy-900">{email ?? "—"}</strong>.
        {sendsToSgp ? " Em seguida, envia o cadastro ao SGP (cliente e contrato, sem OS)." : null}
      </p>
      <Button type="submit" disabled={pending || !email} className="h-10 bg-emerald-600 px-4 font-semibold hover:bg-emerald-700">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />}
        {pending ? "Aprovando…" : "Aprovar pedido"}
      </Button>
    </form>
    </Panel>
  );
}

const DECISION_LABELS: Record<RequestDecision, string> = {
  EM_ANALISE: "Marcar em análise",
  CORRECAO_SOLICITADA: "Pedir correção ao cliente",
  REJEITADA: "Recusar pedido",
  CANCELADA: "Cancelar pedido",
};

export function DecisionForm({ protocol, decisions }: { protocol: string; decisions: readonly RequestDecision[] }) {
  const [state, action, pending] = useActionState(decideRequestAction, undefined);
  const [decision, setDecision] = useState<RequestDecision | "">("");
  if (decisions.length === 0) return null;

  const needsNote = decision !== "" && decision !== "EM_ANALISE";
  const values = state && !state.ok ? state.values : undefined;

  return (
    <form action={action} noValidate className="space-y-4">
      <input type="hidden" name="protocol" value={protocol} />
      {state ? <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert> : null}

      <fieldset>
        <legend className="text-sm font-medium text-navy-900">Ação</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {decisions.map((d) => (
            <label
              key={d}
              className={cn(
                "inline-flex h-9 cursor-pointer items-center rounded-md border px-3 text-sm has-checked:border-brand-600 has-checked:bg-brand-50 has-checked:text-brand-700",
                (d === "REJEITADA" || d === "CANCELADA") && "has-checked:border-red-400 has-checked:bg-red-50 has-checked:text-red-700",
              )}
            >
              <input
                type="radio"
                name="decision"
                value={d}
                className="sr-only"
                defaultChecked={values?.decision === d}
                onChange={() => setDecision(d)}
              />
              {DECISION_LABELS[d]}
            </label>
          ))}
        </div>
        {state && !state.ok && state.fieldErrors?.decision ? (
          <p className="mt-1 text-[13px] text-destructive">{state.fieldErrors.decision}</p>
        ) : null}
      </fieldset>

      <Field
        key={state && !state.ok ? "erro" : "ok"}
        label={needsNote ? "Motivo (aparece no histórico do pedido)" : "Observação"}
        optional={!needsNote}
        error={state && !state.ok ? state.fieldErrors?.note : undefined}
      >
        {(a11y) => (
          <textarea
            {...a11y}
            name="note"
            rows={3}
            maxLength={500}
            defaultValue={values?.note}
            className={cn(inputClass, "h-auto py-2 leading-relaxed")}
            placeholder="Ex.: endereço fora da área de cobertura; CPF não confere…"
          />
        )}
      </Field>

      <Button type="submit" disabled={pending || decision === ""} variant="outline" className="h-10 px-4">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {pending ? "Salvando…" : "Salvar"}
      </Button>
    </form>
  );
}
