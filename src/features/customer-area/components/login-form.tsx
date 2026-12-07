"use client";

import { Loader2, LogIn } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { signInAction } from "../actions";
import { Field, FormAlert, inputClass, PasswordInput } from "./form-bits";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signInAction, undefined);

  return (
    <form action={action} noValidate className="space-y-5">
      {state?.error ? <FormAlert>{state.error}</FormAlert> : null}
      <input type="hidden" name="next" value={next ?? ""} />

      <Field label="E-mail" error={state?.fieldErrors?.email}>
        {(a11y) => (
          <input
            {...a11y}
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="voce@exemplo.com"
            defaultValue={state?.values?.email}
            className={inputClass}
            required
          />
        )}
      </Field>

      <Field label="Senha" error={state?.fieldErrors?.password}>
        {(a11y) => <PasswordInput {...a11y} name="password" autoComplete="current-password" required />}
      </Field>

      <Button type="submit" disabled={pending} className="h-11 w-full bg-brand-600 text-[15px] font-semibold hover:bg-brand-700">
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
        {pending ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
