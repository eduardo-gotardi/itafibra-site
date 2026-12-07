"use client";

import { Loader2, Save } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/features/customer-area/components/form-bits";
import { cn } from "@/lib/utils";

import { savePlanAction } from "../actions/plans";

export type PlanFormInitial = {
  id: string;
  name: string;
  category: string;
  speedMbps: string;
  price: string;
  description: string;
  benefits: string;
  featured: boolean;
  featuredLabel: string;
  status: string;
  sortOrder: string;
};

export function PlanForm({ initial }: { initial: PlanFormInitial }) {
  const [state, action, pending] = useActionState(savePlanAction, undefined);
  const values = state && !state.ok ? state.values : undefined;
  const v = {
    ...initial,
    ...(values ? { ...values, featured: values.featured === "on" } : {}),
  } as PlanFormInitial;
  const errors = state && !state.ok ? state.fieldErrors : undefined;
  const formKey = state ? (state.ok ? "salvo" : JSON.stringify(values ?? {})) : "inicial";

  return (
    <form key={formKey} action={action} noValidate className="space-y-6">
      <input type="hidden" name="id" value={initial.id} />
      {state ? <FormAlert tone={state.ok ? "success" : "error"}>{state.message}</FormAlert> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nome" error={errors?.name} hint="Ex.: 700 Mega">
          {(a11y) => <input {...a11y} name="name" defaultValue={v.name} maxLength={40} className={inputClass} required />}
        </Field>
        {/* key no Field: recria o <select> para o React 19 reaplicar o valor depois do reset */}
        <Field key={`categoria-${v.category}`} label="Categoria" error={errors?.category}>
          {(a11y) => (
            <select
              {...a11y}
              name="category"
              defaultValue={v.category}
              className={cn(inputClass, "pr-8")}
            >
              <option value="fidelidade">Com fidelidade</option>
              <option value="sem-fidelidade">Sem fidelidade</option>
              <option value="radio">Sítio · via rádio</option>
            </select>
          )}
        </Field>
        <Field label="Velocidade (Mbps)" error={errors?.speedMbps} optional hint="Deixe vazio se a velocidade é informada pela equipe.">
          {(a11y) => <input {...a11y} name="speedMbps" defaultValue={v.speedMbps} inputMode="numeric" className={inputClass} />}
        </Field>
        <Field label="Mensalidade (R$)" error={errors?.price} hint="Ex.: 99,90">
          {(a11y) => <input {...a11y} name="price" defaultValue={v.price} inputMode="decimal" className={inputClass} required />}
        </Field>
        <Field label="Descrição" error={errors?.description} className="sm:col-span-2" optional>
          {(a11y) => (
            <textarea {...a11y} name="description" defaultValue={v.description} rows={2} maxLength={300} className={cn(inputClass, "h-auto py-2")} />
          )}
        </Field>
        <Field label="Benefícios (um por linha)" error={errors?.benefits} className="sm:col-span-2" optional hint="Até 8 linhas.">
          {(a11y) => (
            <textarea {...a11y} name="benefits" defaultValue={v.benefits} rows={5} className={cn(inputClass, "h-auto py-2 leading-relaxed")} />
          )}
        </Field>
        <Field key={`status-${v.status}`} label="Disponibilidade" error={errors?.status}>
          {(a11y) => (
            <select {...a11y} name="status" defaultValue={v.status} className={cn(inputClass, "pr-8")}>
              <option value="disponivel">Disponível (aparece e pode ser contratado)</option>
              <option value="sob-consulta">Sob consulta (aparece, contratação liberada)</option>
              <option value="indisponivel">Indisponível (some do site)</option>
            </select>
          )}
        </Field>
        <Field label="Ordem de exibição" error={errors?.sortOrder} hint="Menor aparece primeiro.">
          {(a11y) => <input {...a11y} name="sortOrder" defaultValue={v.sortOrder} inputMode="numeric" className={inputClass} />}
        </Field>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <label className="inline-flex items-center gap-2 text-sm font-medium text-navy-900">
            <input type="checkbox" name="featured" defaultChecked={v.featured} className="size-4 accent-brand-600" />
            Destacar no site
          </label>
          <Field label="Rótulo do destaque" error={errors?.featuredLabel} optional hint="Ex.: Maior velocidade">
            {(a11y) => <input {...a11y} name="featuredLabel" defaultValue={v.featuredLabel} maxLength={30} className={inputClass} />}
          </Field>
        </div>
      </div>

      <Button type="submit" disabled={pending} className="h-10 bg-brand-600 px-5 font-semibold hover:bg-brand-700">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />}
        {pending ? "Salvando…" : initial.id ? "Salvar plano" : "Criar plano"}
      </Button>
    </form>
  );
}
