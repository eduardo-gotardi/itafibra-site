"use client";

import { KeyRound, Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { changePasswordAction } from "../actions";
import { PASSWORD_MAX, PASSWORD_MIN } from "../schemas";
import { Field, FormAlert, PasswordInput } from "./form-bits";

export function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState(changePasswordAction, undefined);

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

      <Button type="submit" disabled={pending} className="h-11 w-full bg-brand-600 text-[15px] font-semibold hover:bg-brand-700 sm:w-auto sm:px-6">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
        {pending ? "Salvando…" : forced ? "Definir senha e continuar" : "Alterar senha"}
      </Button>
    </form>
  );
}
