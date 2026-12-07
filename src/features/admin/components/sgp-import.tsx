"use client";

import { Download, Loader2, Search } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass, PasswordInput } from "@/features/customer-area/components/form-bits";
import { Panel, StatusBadge } from "@/features/customer-area/components/ui";
import { contractTone, guessPlanId } from "@/features/payments/sgp";
import { BRAZIL_STATES, formatCep, formatCpf, formatPhone } from "@/lib/validation/br";

import { importSgpCustomerAction, lookupSgpImportAction, type SgpImportCandidate, type SgpLookupResult } from "../actions/sgp-import";
import { TemporaryPassword } from "./temporary-password";

export type ImportPlanOption = { id: string; name: string; speedMbps: number | null; available: boolean; priceLabel: string };

const DUE_DAYS = [5, 10, 15, 20, 25];

/**
 * Importar do SGP: busca os contratos pelo CPF, a equipe escolhe um, confere
 * os dados (vindos do SGP) e importa. Fica montado depois do sucesso para a
 * senha provisória não se perder.
 */
export function SgpImportFlow({ plans }: { plans: ImportPlanOption[] }) {
  const [cpf, setCpf] = useState("");
  const [lookup, setLookup] = useState<SgpLookupResult | null>(null);
  const [selected, setSelected] = useState<SgpImportCandidate | null>(null);
  const [searching, startSearch] = useTransition();

  function search(e: React.FormEvent) {
    e.preventDefault();
    setSelected(null);
    startSearch(async () => setLookup(await lookupSgpImportAction(cpf)));
  }

  return (
    <div className="space-y-6">
      <Panel title="1. Buscar no SGP" description="Digite o CPF do cliente como está cadastrado no SGP.">
        <form onSubmit={search} className="flex flex-wrap items-end gap-3">
          <Field label="CPF" className="w-56">
            {(a11y) => (
              <input
                {...a11y}
                value={cpf}
                onChange={(e) => setCpf(formatCpf(e.target.value))}
                inputMode="numeric"
                autoComplete="off"
                placeholder="000.000.000-00"
                className={inputClass}
              />
            )}
          </Field>
          <Button type="submit" disabled={searching || cpf.replace(/\D/g, "").length < 11} className="h-11 bg-brand-600 px-4 hover:bg-brand-700">
            {searching ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}
            Buscar no SGP
          </Button>
        </form>
        {lookup && !lookup.ok ? (
          <div className="mt-4">
            <FormAlert>{lookup.message}</FormAlert>
          </div>
        ) : null}
      </Panel>

      {lookup?.ok ? (
        <Panel
          title="2. Escolher o contrato"
          description={lookup.candidates.length ? `${lookup.candidates.length} contrato(s) com este CPF no SGP.` : undefined}
        >
          {lookup.existing ? (
            <div className="mb-4 rounded-md bg-brand-50 px-3.5 py-3 text-sm text-navy-900 ring-1 ring-brand-100 ring-inset">
              Este CPF já é cliente do site:{" "}
              <Link href={`/admin/clientes/${lookup.existing.id}`} className="font-medium text-brand-700 hover:underline">
                {lookup.existing.fullName}
              </Link>
              . Importar um contrato adiciona uma assinatura à conta dele
              {lookup.existing.hasAccess ? ", que continua com o mesmo login e senha." : "."}
            </div>
          ) : null}
          {lookup.candidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum contrato encontrado no SGP com este CPF.</p>
          ) : (
            <ul className="space-y-3">
              {lookup.candidates.map((c) => (
                <li key={c.contractId} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-navy-900">
                      <span className="font-mono">Contrato {c.contractId}</span> · {c.planName || "—"}
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      {c.fullName} · {[c.street && `${c.street}, ${c.number}`, c.district, c.city].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={contractTone(c.statusCode)}>{c.statusLabel}</StatusBadge>
                    {c.linked ? (
                      <StatusBadge tone="neutral">Já está no site</StatusBadge>
                    ) : (
                      <Button
                        type="button"
                        variant={selected?.contractId === c.contractId ? "default" : "outline"}
                        className="h-9 px-3"
                        onClick={() => setSelected(c)}
                      >
                        {selected?.contractId === c.contractId ? "Selecionado" : "Importar este contrato"}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      ) : null}

      {lookup?.ok && selected ? (
        <ImportForm
          key={selected.contractId}
          cpf={lookup.cpf}
          candidate={selected}
          plans={plans}
          lockedEmail={lookup.existing?.hasAccess ? lookup.existing.email : null}
        />
      ) : null}
    </div>
  );
}

function ImportForm({
  cpf,
  candidate,
  plans,
  lockedEmail,
}: {
  cpf: string;
  candidate: SgpImportCandidate;
  plans: ImportPlanOption[];
  lockedEmail: string | null;
}) {
  const [state, action, pending] = useActionState(importSgpCustomerAction, undefined);

  if (state?.ok) {
    return (
      <Panel title="Cliente importado">
        <div className="space-y-4">
          <FormAlert tone="success">{state.message}</FormAlert>
          {state.temporaryPassword ? (
            <TemporaryPassword password={state.temporaryPassword} login={state.login} />
          ) : (
            <p className="text-sm text-muted-foreground">O cliente continua entrando com o login e a senha que já usa.</p>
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

  const initial: Record<string, string> = {
    fullName: candidate.fullName,
    rg: "",
    birthDate: candidate.birthDate,
    phone: candidate.phone ? formatPhone(candidate.phone) : "",
    email: lockedEmail ?? candidate.email,
    cep: candidate.cep ? formatCep(candidate.cep) : "",
    state: candidate.state,
    city: candidate.city,
    district: candidate.district,
    street: candidate.street,
    number: candidate.number,
    complement: candidate.complement,
    reference: candidate.reference,
    planId: guessPlanId(candidate.planName, plans),
    dueDay: "10",
    wifiSsid: candidate.wifiSsid,
    wifiPassword: "",
  };
  const returned = state && !state.ok ? state.values : undefined;
  const v = { ...initial, ...returned };
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const formKey = returned ? JSON.stringify(returned) : "inicial";

  const input = (name: string, label: string, props: React.ComponentProps<"input"> = {}, hint?: string) => (
    <Field key={`${name}-${formKey}`} label={label} error={errors?.[name]} hint={hint} optional={props.required === false}>
      {(a11y) => <input {...a11y} {...props} required={undefined} name={name} defaultValue={v[name]} className={`${inputClass} read-only:bg-slate-50 read-only:text-slate-500`} />}
    </Field>
  );

  return (
    <Panel
      title={`3. Conferir e importar · contrato ${candidate.contractId}`}
      description="Dados vindos do SGP. Confira, complete o que faltar e corrija se precisar."
    >
      <form
        key={formKey}
        action={action}
        noValidate
        onSubmit={(e) => {
          if (!window.confirm(`Importar o contrato ${candidate.contractId}? ${lockedEmail ? "O contrato será adicionado à conta do cliente." : "Isso cria o acesso à Área do cliente com uma senha provisória."}`)) {
            e.preventDefault();
          }
        }}
        className="space-y-6"
      >
        <input type="hidden" name="contractId" value={candidate.contractId} />
        <input type="hidden" name="cpf" value={cpf} />
        {state && !state.ok ? <FormAlert>{state.message}</FormAlert> : null}

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-navy-900">Cliente</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{input("fullName", "Nome completo", { autoComplete: "off" })}</div>
            <Field label="CPF">{(a11y) => <input {...a11y} value={formatCpf(cpf)} readOnly className={`${inputClass} bg-slate-50 text-slate-500`} />}</Field>
            {input("rg", "RG", { required: false })}
            {input("birthDate", "Data de nascimento (DD/MM/AAAA)", { inputMode: "numeric" })}
            {input("phone", "Telefone", { inputMode: "tel" })}
            <div className="sm:col-span-2">
              {input(
                "email",
                "E-mail (login da Área do cliente)",
                { type: "email", readOnly: Boolean(lockedEmail) },
                lockedEmail ? "Login atual do cliente: não muda." : "Confira com o cliente: é por ele que ele entra no site.",
              )}
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-navy-900">Endereço de instalação</legend>
          <div className="grid gap-4 sm:grid-cols-6">
            <div className="sm:col-span-2">{input("cep", "CEP", { inputMode: "numeric" })}</div>
            <Field key={`state-${formKey}`} label="Estado" error={errors?.state} className="sm:col-span-1">
              {(a11y) => (
                <select {...a11y} name="state" defaultValue={v.state} className={inputClass}>
                  <option value="">UF</option>
                  {BRAZIL_STATES.map((uf) => (
                    <option key={uf} value={uf}>
                      {uf}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <div className="sm:col-span-3">{input("city", "Cidade")}</div>
            <div className="sm:col-span-3">{input("district", "Bairro")}</div>
            <div className="sm:col-span-3">{input("street", "Rua")}</div>
            <div className="sm:col-span-2">{input("number", "Número (ou S/N)")}</div>
            <div className="sm:col-span-4">{input("complement", "Complemento", { required: false })}</div>
            <div className="sm:col-span-6">{input("reference", "Ponto de referência", { required: false })}</div>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-navy-900">Plano no site</legend>
          <p className="-mt-2 text-[13px] text-muted-foreground">
            No SGP: <strong className="text-navy-900">{candidate.planName || "—"}</strong>. As mensalidades e os valores cobrados continuam vindo do
            SGP; o plano do site é o que aparece para o cliente.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field key={`plan-${formKey}`} label="Plano" error={errors?.planId}>
              {(a11y) => (
                <select {...a11y} name="planId" defaultValue={v.planId} className={inputClass}>
                  <option value="">Selecione…</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.priceLabel}
                      {p.available ? "" : " (indisponível no site)"}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field key={`due-${formKey}`} label="Dia de vencimento" error={errors?.dueDay} hint="Confira no SGP.">
              {(a11y) => (
                <select {...a11y} name="dueDay" defaultValue={v.dueDay} className={inputClass}>
                  {DUE_DAYS.map((d) => (
                    <option key={d} value={d}>
                      Dia {d}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-navy-900">
            Wi-Fi <span className="font-normal text-muted-foreground">(opcional: pode ficar para depois)</span>
          </legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {input("wifiSsid", "Nome da rede", { autoComplete: "off", required: false })}
            <Field key={`wifipw-${formKey}`} label="Senha do Wi-Fi" error={errors?.wifiPassword} optional hint="Guardada criptografada.">
              {(a11y) => <PasswordInput {...a11y} name="wifiPassword" autoComplete="new-password" />}
            </Field>
          </div>
        </fieldset>

        <Button type="submit" disabled={pending} className="h-10 bg-emerald-600 px-4 font-semibold hover:bg-emerald-700">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
          {pending ? "Importando…" : "Importar cliente"}
        </Button>
      </form>
    </Panel>
  );
}
