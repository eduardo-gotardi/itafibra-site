"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { useController, useFormContext, useWatch } from "react-hook-form";

import { hiringConfig } from "@/config/hiring";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BRAZIL_STATES, formatBrDate, formatCep, formatCpf, formatPhone, onlyDigits } from "@/lib/validation/br";
import { type Plan, type PlanCategory, planCategoryLabels } from "@/types/plan";

import type { HiringFormValues } from "../schema";
import { FieldShell, SelectField, TextField } from "./fields";

const stateOptions = BRAZIL_STATES.map((uf) => ({ value: uf, label: uf }));

/* ----------------------------- Etapa 1 ----------------------------- */

export function PersonalStep() {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <TextField name="fullName" label="Nome completo" autoComplete="name" className="sm:col-span-2" />
      <TextField
        name="cpf"
        label="CPF"
        mask={formatCpf}
        inputMode="numeric"
        placeholder="000.000.000-00"
        hint="Conferimos o formato e os dígitos verificadores."
      />
      <TextField name="rg" label="RG" optional inputMode="text" placeholder="Somente números" autoComplete="off" />
      <TextField
        name="birthDate"
        label="Data de nascimento"
        mask={formatBrDate}
        inputMode="numeric"
        placeholder="DD/MM/AAAA"
        autoComplete="bday"
      />
      <TextField
        name="phone"
        label="Telefone (com DDD)"
        mask={formatPhone}
        inputMode="tel"
        placeholder="(67) 99999-9999"
        autoComplete="tel-national"
        hint="Usaremos este número para falar sobre a instalação."
      />
      <TextField
        name="email"
        label="E-mail"
        type="email"
        inputMode="email"
        placeholder="voce@exemplo.com"
        autoComplete="email"
        className="sm:col-span-2"
        hint="Será o seu login na Área do cliente depois que o pedido for aprovado."
      />
      <p className="text-[13px] leading-relaxed text-muted-foreground sm:col-span-2">
        Ao continuar, guardamos seu nome e telefone para que a equipe ITAFIBRA possa retomar o contato caso você não
        conclua a solicitação.
      </p>
    </div>
  );
}

/* ----------------------------- Etapa 2 ----------------------------- */

type CepStatus = "idle" | "loading" | "found" | "not-found" | "failed";

type ViaCepResponse = {
  erro?: boolean | string;
  uf?: string;
  localidade?: string;
  bairro?: string;
  logradouro?: string;
};

/**
 * Preenchimento automático pelo CEP usando a base pública ViaCEP.
 * Apenas conveniência: se falhar, o visitante preenche manualmente e o
 * envio nunca depende dessa consulta.
 */
function useCepAutofill() {
  const { setValue, getValues, control } = useFormContext<HiringFormValues>();
  const cep = useWatch({ control, name: "cep" });
  const [status, setStatus] = useState<CepStatus>("idle");
  const lastFilled = useRef<Partial<Record<"state" | "city" | "district" | "street", string>>>({});

  useEffect(() => {
    const digits = onlyDigits(cep ?? "");
    if (digits.length !== 8) {
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 5000);
    setStatus("loading");

    fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: controller.signal })
      .then((r) => (r.ok ? (r.json() as Promise<ViaCepResponse>) : Promise.reject(new Error("http"))))
      .then((data) => {
        if (data.erro) return setStatus("not-found");
        const updates = { state: data.uf, city: data.localidade, district: data.bairro, street: data.logradouro };
        for (const [field, value] of Object.entries(updates) as [keyof typeof updates, string | undefined][]) {
          if (!value) continue;
          const current = getValues(field);
          // Só sobrescreve campos vazios ou preenchidos automaticamente antes.
          if (!current || current === lastFilled.current[field]) {
            setValue(field, value, { shouldValidate: Boolean(current), shouldDirty: true });
            lastFilled.current[field] = value;
          }
        }
        setStatus("found");
      })
      .catch(() => {
        // Abortado pela limpeza do efeito (CEP mudou): não altera o status.
        if (timedOut || !controller.signal.aborted) setStatus("failed");
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cep]);

  return status;
}

const cepHints: Record<CepStatus, string> = {
  idle: "Ao informar o CEP, tentamos preencher o endereço automaticamente (consulta pública ViaCEP).",
  loading: "Buscando endereço…",
  found: "Endereço preenchido automaticamente. Confira os dados abaixo.",
  "not-found": "CEP não encontrado na base pública. Preencha o endereço manualmente.",
  failed: "Não foi possível consultar o CEP agora. Preencha o endereço manualmente.",
};

export function AddressStep() {
  const status = useCepAutofill();

  return (
    <div className="grid gap-5 sm:grid-cols-6">
      <TextField
        name="cep"
        label="CEP"
        mask={formatCep}
        inputMode="numeric"
        placeholder="00000-000"
        autoComplete="postal-code"
        className="sm:col-span-2"
      />
      <p
        className="-mt-2 flex items-center gap-2 text-[13px] text-muted-foreground sm:col-span-4 sm:mt-7"
        aria-live="polite"
      >
        {status === "loading" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
        {status === "found" ? <Check className="size-3.5 text-emerald-600" aria-hidden /> : null}
        {cepHints[status]}
      </p>
      <SelectField name="state" label="Estado" placeholder="UF" options={stateOptions} className="sm:col-span-2" />
      <TextField name="city" label="Cidade" autoComplete="address-level2" className="sm:col-span-4" />
      <TextField name="district" label="Bairro" className="sm:col-span-3" />
      <TextField name="street" label="Rua" autoComplete="address-line1" className="sm:col-span-3" />
      <TextField name="number" label="Número" placeholder="Ex.: 120 ou S/N" className="sm:col-span-2" />
      <TextField
        name="complement"
        label="Complemento"
        optional
        placeholder="Casa, apto, bloco…"
        className="sm:col-span-4"
      />
      <TextField
        name="reference"
        label="Ponto de referência"
        optional
        placeholder="Ex.: próximo à praça"
        className="sm:col-span-6"
      />
    </div>
  );
}

/* ----------------------------- Etapa 3 ----------------------------- */

const categoryOrder: PlanCategory[] = ["fidelidade", "sem-fidelidade", "radio"];

export function PlanStep({ plans }: { plans: Plan[] }) {
  const { control, trigger } = useFormContext<HiringFormValues>();
  const plan = useController({ control, name: "planId" });
  const due = useController({ control, name: "dueDay" });

  return (
    <div className="space-y-8">
      <fieldset aria-describedby={plan.fieldState.error ? "plan-error" : undefined}>
        <legend className="text-sm font-medium text-navy-900">Escolha o plano</legend>
        <div className="mt-3 space-y-5">
          {categoryOrder
            .filter((c) => plans.some((p) => p.category === c))
            .map((category) => (
              <div key={category}>
                <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  {planCategoryLabels[category]}
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {plans
                    .filter((p) => p.category === category)
                    .map((p) => {
                      const checked = plan.field.value === p.id;
                      return (
                        <label
                          key={p.id}
                          className={cn(
                            "relative flex cursor-pointer items-center justify-between gap-4 rounded-md border bg-white px-4 py-3.5 transition-[border-color,box-shadow,background-color] duration-200",
                            checked
                              ? "border-brand-500 bg-brand-50/50 ring-1 ring-brand-500"
                              : "hover:border-brand-200 hover:bg-slate-50/60",
                            "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                          )}
                        >
                          <input
                            type="radio"
                            name={plan.field.name}
                            value={p.id}
                            checked={checked}
                            onChange={() => {
                              plan.field.onChange(p.id);
                              if (plan.fieldState.error) void trigger("planId");
                            }}
                            onBlur={plan.field.onBlur}
                            ref={checked ? plan.field.ref : undefined}
                            className="sr-only"
                          />
                          <span className="flex items-center gap-3">
                            <span
                              aria-hidden
                              className={cn(
                                "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                checked ? "border-brand-600 bg-brand-600" : "border-slate-300",
                              )}
                            >
                              {checked ? <span className="size-1.5 rounded-full bg-white" /> : null}
                            </span>
                            <span>
                              <span className="block font-semibold text-navy-900">{p.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {p.speedMbps ? `${p.speedMbps} Mbps` : "Velocidade sob consulta"}
                              </span>
                            </span>
                          </span>
                          <span className="text-right">
                            <span className="block font-heading font-semibold text-navy-900">
                              {formatBRL(p.monthlyPriceCents)}
                            </span>
                            <span className="block text-xs text-muted-foreground">por mês</span>
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            ))}
        </div>
        {plan.fieldState.error ? (
          <p id="plan-error" role="alert" className="mt-2 text-[13px] text-destructive">
            {plan.fieldState.error.message}
          </p>
        ) : null}
      </fieldset>

      <fieldset aria-describedby={due.fieldState.error ? "due-error" : "due-hint"}>
        <legend className="text-sm font-medium text-navy-900">Dia de vencimento da mensalidade</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {hiringConfig.dueDays.map((day) => {
            const value = String(day);
            const checked = due.field.value === value;
            return (
              <label
                key={day}
                className={cn(
                  "flex h-11 min-w-16 cursor-pointer items-center justify-center rounded-md border bg-white px-4 text-sm font-medium transition-colors duration-200",
                  checked ? "border-brand-600 bg-brand-600 text-white" : "text-slate-700 hover:border-brand-200",
                  "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                )}
              >
                <input
                  type="radio"
                  name={due.field.name}
                  value={value}
                  checked={checked}
                  onChange={() => {
                    due.field.onChange(value);
                    if (due.fieldState.error) void trigger("dueDay");
                  }}
                  onBlur={due.field.onBlur}
                  ref={checked ? due.field.ref : undefined}
                  className="sr-only"
                />
                Dia {day}
              </label>
            );
          })}
        </div>
        {due.fieldState.error ? (
          <p id="due-error" role="alert" className="mt-2 text-[13px] text-destructive">
            {due.fieldState.error.message}
          </p>
        ) : (
          <p id="due-hint" className="mt-2 text-[13px] text-muted-foreground">
            A data definitiva é confirmada pela equipe na aprovação.
          </p>
        )}
      </fieldset>
    </div>
  );
}

/* ----------------------------- Etapa 4 ----------------------------- */

export function WifiStep() {
  const { control, trigger } = useFormContext<HiringFormValues>();
  const password = useController({ control, name: "wifiPassword" });
  const ssid = useWatch({ control, name: "wifiSsid" });
  const [visible, setVisible] = useState(false);
  const value = password.field.value ?? "";
  const error = password.fieldState.error?.message;

  const rules = [
    {
      ok: value.length >= 8 && value.length <= hiringConfig.wifiPasswordMaxLength,
      label: `8 a ${hiringConfig.wifiPasswordMaxLength} caracteres`,
    },
    { ok: /[A-Za-z]/.test(value), label: "Letras" },
    { ok: /\d/.test(value), label: "Números" },
    { ok: !!value && value.toLowerCase() !== (ssid ?? "").toLowerCase(), label: "Diferente do nome da rede" },
  ];

  return (
    <div className="grid gap-5">
      <TextField
        name="wifiSsid"
        label="Nome da rede Wi-Fi"
        placeholder="Ex.: Casa Silva"
        autoComplete="off"
        maxLength={32}
        hint="Até 32 caracteres, sem acentos. Este nome aparece para quem procura redes por perto."
      />

      <FieldShell id="wifi-password" label="Senha da rede Wi-Fi" error={error}>
        <div className="relative">
          <input
            id="wifi-password"
            ref={password.field.ref}
            name={password.field.name}
            type={visible ? "text" : "password"}
            value={value}
            onChange={(e) => {
              password.field.onChange(e.target.value);
              if (password.fieldState.error) void trigger("wifiPassword");
            }}
            onBlur={password.field.onBlur}
            autoComplete="new-password"
            maxLength={hiringConfig.wifiPasswordMaxLength}
            placeholder={`Ex.: ${hiringConfig.wifiPasswordExample}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "wifi-password-error" : "wifi-password-rules"}
            className="h-11 w-full rounded-md border border-input bg-white px-3 pr-11 text-[15px] outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={visible}
            className="absolute top-1/2 right-1.5 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-slate-100 hover:text-navy-900"
          >
            {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        </div>
      </FieldShell>

      <ul id="wifi-password-rules" className="-mt-2 grid gap-1.5 text-[13px] sm:grid-cols-2">
        {rules.map((rule) => (
          <li
            key={rule.label}
            className={cn(
              "flex items-center gap-2 transition-colors",
              rule.ok ? "text-emerald-700" : "text-muted-foreground",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "flex size-4 items-center justify-center rounded-full border transition-colors",
                rule.ok ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300",
              )}
            >
              {rule.ok ? <Check className="size-2.5" strokeWidth={3} /> : null}
            </span>
            {rule.label}
            <span className="sr-only">{rule.ok ? "(atendido)" : "(pendente)"}</span>
          </li>
        ))}
      </ul>

      <p className="flex gap-2.5 rounded-md border bg-slate-50 p-3.5 text-[13px] leading-relaxed text-slate-600">
        <Lock className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />A senha é armazenada de forma
        criptografada e usada somente pela equipe técnica para configurar o seu roteador.
      </p>
    </div>
  );
}
