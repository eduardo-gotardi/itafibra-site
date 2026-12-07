"use client";

import { KeyRound, Loader2, LogIn } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormAlert, inputClass, PasswordInput } from "@/features/customer-area/components/form-bits";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/features/customer-area/schemas";

import { staffChangePasswordAction, staffSignInAction } from "../actions/auth";

export function AdminLoginForm() {
  const [state, action, pending] = useActionState(staffSignInAction, undefined);
  return (
    <form action={action} noValidate className="space-y-5">
      {state?.error ? <FormAlert>{state.error}</FormAlert> : null}
      <Field label="E-mail" error={state?.fieldErrors?.email}>
        {(a11y) => (
          <input
            {...a11y}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="username"
            defaultValue={state?.values?.email}
            className={inputClass}
            required
          />
        )}
      </Field>
      <Field label="Senha" error={state?.fieldErrors?.password}>
        {(a11y) => <PasswordInput {...a11y} name="password" autoComplete="current-password" required />}
      </Field>
      <Button type="submit" disabled={pending} className="h-11 w-full bg-navy-900 text-[15px] font-semibold hover:bg-navy-800">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
        {pending ? "Entrando…" : "Entrar no painel"}
      </Button>
    </form>
  );
}

export function AdminPasswordForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState(staffChangePasswordAction, undefined);
  return (
    <form action={action} noValidate className="space-y-5">
      {state?.error ? <FormAlert>{state.error}</FormAlert> : null}
      {forced ? null : (
        <Field label="Senha atual" error={state?.fieldErrors?.currentPassword}>
          {(a11y) => <PasswordInput {...a11y} name="currentPassword" autoComplete="current-password" required />}
        </Field>
      )}
      <Field
        label="Nova senha"
        error={state?.fieldErrors?.password}
        hint={`De ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres, com letras e números.`}
      >
        {(a11y) => (
          <PasswordInput {...a11y} name="password" autoComplete="new-password" minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} required />
        )}
      </Field>
      <Field label="Repita a nova senha" error={state?.fieldErrors?.confirm}>
        {(a11y) => <PasswordInput {...a11y} name="confirm" autoComplete="new-password" maxLength={PASSWORD_MAX} required />}
      </Field>
      <Button type="submit" disabled={pending} className="h-11 w-full bg-navy-900 text-[15px] font-semibold hover:bg-navy-800 sm:w-auto sm:px-6">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
        {pending ? "Salvando…" : forced ? "Definir senha e entrar" : "Alterar senha"}
      </Button>
    </form>
  );
}
