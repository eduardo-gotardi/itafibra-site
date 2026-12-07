"use client";

import { KeyRound, Loader2, UserPlus } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass } from "@/features/customer-area/components/form-bits";
import { cn } from "@/lib/utils";

import { createStaffAction, resetStaffPasswordAction, updateStaffAction } from "../actions/staff";
import type { StaffRole } from "../permissions";
import { TemporaryPassword } from "./temporary-password";

export function CreateStaffForm() {
  const [state, action, pending] = useActionState(createStaffAction, undefined);
  const values = state && !state.ok ? state.values : undefined;
  const errors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <div className="space-y-4">
      {state?.ok ? (
        <>
          <FormAlert tone="success">{state.message}</FormAlert>
          {state.temporaryPassword ? <TemporaryPassword password={state.temporaryPassword} login={state.login} /> : null}
        </>
      ) : null}
      <form key={state?.ok ? "novo" : JSON.stringify(values ?? {})} action={action} noValidate className="space-y-4">
        {state && !state.ok ? <FormAlert>{state.message}</FormAlert> : null}
        <Field label="Nome completo" error={errors?.fullName}>
          {(a11y) => <input {...a11y} name="fullName" defaultValue={values?.fullName} maxLength={120} className={inputClass} />}
        </Field>
        <Field label="E-mail (login)" error={errors?.email}>
          {(a11y) => <input {...a11y} name="email" type="email" defaultValue={values?.email} maxLength={254} className={inputClass} />}
        </Field>
        <Field label="Perfil" error={errors?.role}>
          {(a11y) => (
            <select {...a11y} name="role" defaultValue={values?.role || "atendente"} className={cn(inputClass, "pr-8")}>
              <option value="atendente">Atendente</option>
              <option value="admin">Administrador</option>
            </select>
          )}
        </Field>
        <Button type="submit" disabled={pending} className="h-10 bg-brand-600 px-4 font-semibold hover:bg-brand-700">
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />}
          {pending ? "Cadastrando…" : "Cadastrar"}
        </Button>
      </form>
    </div>
  );
}

/** Perfil e ativo/inativo de um funcionário. */
export function StaffRowForm({ userId, role, active, isSelf }: { userId: string; role: StaffRole; active: boolean; isSelf: boolean }) {
  const [state, action, pending] = useActionState(updateStaffAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="userId" value={userId} />
      <label className="sr-only" htmlFor={`role-${userId}`}>
        Perfil
      </label>
      <select
        id={`role-${userId}`}
        key={`${role}-${state?.ok ? "ok" : "x"}`}
        name="role"
        defaultValue={role}
        disabled={isSelf}
        className="h-8 rounded-md border bg-white px-2 text-[13px] disabled:opacity-60"
      >
        <option value="atendente">Atendente</option>
        <option value="admin">Administrador</option>
      </select>
      <label className="sr-only" htmlFor={`active-${userId}`}>
        Situação
      </label>
      <select
        id={`active-${userId}`}
        key={`${active}-${state?.ok ? "ok" : "x"}`}
        name="active"
        defaultValue={String(active)}
        disabled={isSelf}
        className="h-8 rounded-md border bg-white px-2 text-[13px] disabled:opacity-60"
      >
        <option value="true">Ativo</option>
        <option value="false">Desativado</option>
      </select>
      {isSelf ? (
        <span className="text-xs text-muted-foreground">(você)</span>
      ) : (
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-white px-2.5 text-[13px] font-medium hover:bg-slate-50 disabled:opacity-60"
        >
          {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          Salvar
        </button>
      )}
      {state ? (
        <span role={state.ok ? "status" : "alert"} className={cn("w-full text-xs", state.ok ? "text-emerald-700" : "text-red-700")}>
          {state.message}
        </span>
      ) : null}
    </form>
  );
}

export function ResetStaffPassword({ userId, name }: { userId: string; name: string }) {
  const [state, action, pending] = useActionState(resetStaffPasswordAction, undefined);
  if (state?.ok && state.temporaryPassword) {
    return (
      <div className="mt-2">
        <TemporaryPassword password={state.temporaryPassword} login={state.login} />
      </div>
    );
  }
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Gerar nova senha provisória para ${name}? A senha atual deixa de funcionar.`)) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="userId" value={userId} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border bg-white px-2.5 text-[13px] font-medium hover:bg-slate-50 disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <KeyRound className="size-3.5" aria-hidden />}
        Nova senha
      </button>
      {state && !state.ok ? (
        <span role="alert" className="text-xs text-red-700">
          {state.message}
        </span>
      ) : null}
    </form>
  );
}
