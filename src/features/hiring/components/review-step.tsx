"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, FileText, Pencil } from "lucide-react";
import { useController, useFormContext, useWatch } from "react-hook-form";

import { routes } from "@/config/site";
import { contract } from "@/content/contract";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Plan } from "@/types/plan";

import type { HiringFormValues } from "../schema";

type Row = { label: string; value: React.ReactNode };

function Section({ title, rows, onEdit }: { title: string; rows: Row[]; onEdit: () => void }) {
  return (
    <section className="rounded-md border bg-white">
      <header className="flex items-center justify-between border-b px-4 py-3">
        <h3 className="text-sm font-semibold text-navy-900">{title}</h3>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-800"
        >
          <Pencil className="size-3.5" aria-hidden />
          Editar
          <span className="sr-only">{title.toLowerCase()}</span>
        </button>
      </header>
      <dl className="grid gap-x-6 gap-y-3 px-4 py-4 text-sm sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{row.label}</dt>
            <dd className="mt-0.5 break-words text-navy-900">{row.value || "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function MaskedSecret({ value }: { value: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono">{visible ? value : "•".repeat(Math.min(value.length, 12))}</span>
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        className="rounded p-1 text-muted-foreground hover:bg-slate-100 hover:text-navy-900"
      >
        {visible ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
      </button>
    </span>
  );
}

export function ReviewStep({ plans, goTo }: { plans: Plan[]; goTo: (step: number) => void }) {
  const { control, trigger } = useFormContext<HiringFormValues>();
  const v = useWatch({ control }) as HiringFormValues;
  const consent = useController({ control, name: "acceptTerms" });
  const plan = plans.find((p) => p.id === v.planId);
  const consentError = consent.fieldState.error?.message;

  const addressLine = [v.street, v.number].filter(Boolean).join(", ");

  return (
    <div className="space-y-4">
      <Section
        title="Dados pessoais"
        onEdit={() => goTo(0)}
        rows={[
          { label: "Nome completo", value: v.fullName },
          { label: "CPF", value: v.cpf },
          { label: "RG", value: v.rg },
          { label: "Data de nascimento", value: v.birthDate },
          { label: "Telefone", value: v.phone },
          { label: "E-mail", value: v.email },
        ]}
      />
      <Section
        title="Endereço de instalação"
        onEdit={() => goTo(1)}
        rows={[
          { label: "Endereço", value: addressLine },
          { label: "Complemento", value: v.complement },
          { label: "Bairro", value: v.district },
          { label: "Cidade / UF", value: [v.city, v.state].filter(Boolean).join(" / ") },
          { label: "CEP", value: v.cep },
          { label: "Ponto de referência", value: v.reference },
        ]}
      />
      <Section
        title="Plano"
        onEdit={() => goTo(2)}
        rows={[
          { label: "Plano", value: plan ? `${plan.name}${plan.speedMbps ? ` · ${plan.speedMbps} Mbps` : ""}` : "" },
          { label: "Mensalidade", value: plan ? formatBRL(plan.monthlyPriceCents) : "" },
          { label: "Vencimento", value: v.dueDay ? `Todo dia ${v.dueDay}` : "" },
        ]}
      />
      <Section
        title="Wi-Fi"
        onEdit={() => goTo(3)}
        rows={[
          { label: "Nome da rede", value: v.wifiSsid },
          { label: "Senha", value: v.wifiPassword ? <MaskedSecret value={v.wifiPassword} /> : "" },
        ]}
      />

      <ContractPanel />

      <div
        className={cn(
          "rounded-md border bg-slate-50 p-4 text-[13px] leading-relaxed text-slate-600",
          consentError && "border-destructive/50",
        )}
      >
        <p>
          Para analisar sua solicitação, a ITAFIBRA vai tratar os dados informados acima (identificação, contato,
          endereço de instalação, plano e configuração do Wi-Fi) com a finalidade de avaliar a contratação, agendar a
          instalação e entrar em contato com você. Os dados ficam restritos à equipe da ITAFIBRA.
        </p>
        <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-navy-900">
          <input
            type="checkbox"
            ref={consent.field.ref}
            name={consent.field.name}
            checked={consent.field.value === true}
            onChange={(e) => {
              consent.field.onChange(e.target.checked);
              if (consentError) void trigger("acceptTerms");
            }}
            onBlur={consent.field.onBlur}
            aria-invalid={consentError ? true : undefined}
            aria-describedby={consentError ? "consent-error" : undefined}
            className="mt-0.5 size-4 shrink-0 accent-brand-600"
          />
          <span>
            Li e aceito os{" "}
            <Link
              href={routes.terms}
              target="_blank"
              className="font-medium text-brand-600 underline underline-offset-2"
            >
              termos de uso
            </Link>{" "}
            e a{" "}
            <Link
              href={routes.privacy}
              target="_blank"
              className="font-medium text-brand-600 underline underline-offset-2"
            >
              política de privacidade
            </Link>
            , e autorizo o uso dos meus dados para esta solicitação.
          </span>
        </label>
        {consentError ? (
          <p id="consent-error" role="alert" className="mt-2 text-[13px] text-destructive">
            {consentError}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Exibe o contrato oficial (quando publicado) com aceite obrigatório. */
function ContractPanel() {
  const { control, trigger } = useFormContext<HiringFormValues>();
  const accept = useController({ control, name: "acceptContract" });
  const error = accept.fieldState.error?.message;

  return (
    <section className={cn("rounded-md border bg-white", error && "border-destructive/50")}>
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <FileText className="size-4 text-brand-600" aria-hidden />
        <h3 className="text-sm font-semibold text-navy-900">{contract.title}</h3>
      </header>

      {contract.available && contract.body ? (
        <div className="px-4 py-4">
          <div
            tabIndex={0}
            aria-label="Texto do contrato"
            className="max-h-72 overflow-y-auto rounded-md border bg-slate-50 p-4 text-[13px] leading-relaxed whitespace-pre-line text-slate-700 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {contract.body}
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-navy-900">
            <input
              type="checkbox"
              ref={accept.field.ref}
              name={accept.field.name}
              checked={accept.field.value === true}
              onChange={(e) => {
                accept.field.onChange(e.target.checked);
                if (error) void trigger("acceptContract");
              }}
              onBlur={accept.field.onBlur}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "contract-error" : undefined}
              className="mt-0.5 size-4 shrink-0 accent-brand-600"
            />
            <span>
              Li e aceito o contrato de prestação de serviço{contract.version ? ` (versão ${contract.version})` : ""}.
            </span>
          </label>
          {error ? (
            <p id="contract-error" role="alert" className="mt-2 text-[13px] text-destructive">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="px-4 py-4 text-[13px] leading-relaxed text-muted-foreground">
          O contrato de prestação de serviço será apresentado pela equipe ITAFIBRA na confirmação da contratação, antes
          da instalação.
        </p>
      )}
    </section>
  );
}
